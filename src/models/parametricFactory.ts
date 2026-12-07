import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type {
  BuildInteractionKind,
  BuildTask,
  BuiltPartObject,
  FurnitureArchetype,
  FurnitureModelDefinition,
  IkeaCatalogItem,
  LoupeKind,
  ParametricBlueprint,
  ParametricVisualRecipe,
  PartPose,
  PartSpec,
  PrepGuide,
  PrepToolSpec,
  StageCallout,
  StepCaution,
  StepLoupe,
  StepNeedItem,
  StepSpec,
  UnpackChecklistItem,
  Vec3,
} from '../types/furniture';
import {
  createBeveledBoard,
  createDoubleEndedBoltGroup,
  createDowelGroup,
  createHexScrewGroup,
  createRoundedRectShape,
  createStudioMaterialPalette,
  finalizeBuiltPart,
  finishToneToSurfaceKey,
  type StudioMaterialPalette,
} from '../three/materials';
import { PARAMETRIC_RECIPES } from '../data/parametricRecipes';
import { buildCamFastener, createPanelGeometry, rectangularOutline, type PanelBore } from './panelGeometry';

type Axis = 'x' | 'y' | 'z';
type Sign = -1 | 1;
type Surface = Exclude<keyof StudioMaterialPalette, 'edge'>;
type Profile = {
  outline: [number, number][];
  rotation?: THREE.Euler;
  bevel?: number;
  faceOutline?: [number, number][];
  throughSlot?: [number, number][];
};
type MeshSpec = { geometry: THREE.BufferGeometry; surface?: Surface; at?: Vec3 };
type Piece = {
  spec: PartSpec;
  size: Vec3;
  /** Offset from piece local origin to its visual bounding-box center (usually [0,0,0]) */
  centerOffset?: Vec3;
  getLayoutBounds?: () => THREE.Box3;
  mountingFaces?: { pos: Vec3; thickness: number }[];
  make: (palette: StudioMaterialPalette) => BuiltPartObject;
};
type Board = Piece & { bores: PanelBore[] };
type Task = { pieces: Piece[]; align?: Axis; interaction?: BuildInteractionKind };
type Stage = {
  label: string;
  direction: string;
  undo: string;
  tip: string;
  tasks: Task[];
  stagePose?: { pos: Vec3; rot: Vec3 };
  partOverrides?: StepSpec['partOverrides'];
  isolateParts?: boolean;
  caution?: StepCaution;
};

const signs = [-1, 1] as const;
const axisIndex: Record<Axis, number> = { x: 0, y: 1, z: 2 };
const origin: Vec3 = [0, 0, 0];
const uprightPose = { pos: origin, rot: origin };
const defaultBlueprints: Record<IkeaCatalogItem['category'], ParametricBlueprint> = {
  stool: { archetype: 'step-stool', dimsCm: [43, 39, 50], finish: 'birch' },
  table: { archetype: 'four-leg-table', dimsCm: [55, 55, 45], finish: 'white' },
  storage: { archetype: 'cabinet-door', dimsCm: [60, 40, 70], finish: 'white' },
  shelf: { archetype: 'tall-bookcase', dimsCm: [80, 28, 180], finish: 'oak' },
  chair: { archetype: 'seating-chair', dimsCm: [48, 50, 85], finish: 'birch' },
  sofa: { archetype: 'seating-chair', dimsCm: [200, 90, 80], finish: 'warm-grey' },
  desk: { archetype: 'office-desk', dimsCm: [120, 60, 75], finish: 'white' },
};

function bounded(value: number | undefined, fallback: number, min: number, max: number) {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : fallback;
}
function count(value: number | undefined, fallback: number, min: number, max: number) {
  return Math.round(bounded(value, fallback, min, max));
}
function sizeOf([w, h, d]: Vec3) {
  return [w, d, h].map((measure) => Math.max(1, Math.round(measure * 1000))).join(' × ') + ' mm';
}
function compactCm([w, h, d]: Vec3) {
  const vals = [w, d, h].map((m) => Math.max(1, Math.round(m * 100)));
  return `${vals[0]} × ${vals[1]} × ${vals[2]} cm`;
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
// Bounds used for packing include handles, rails and other off-center fittings.
function meshBounds(entries: MeshSpec[], bounds = new THREE.Box3()) {
  const offset = new THREE.Vector3();
  for (const { geometry, at = origin } of entries) {
    geometry.computeBoundingBox();
    bounds.union(geometry.boundingBox!.translate(offset.set(...at)));
    geometry.dispose();
  }
  return bounds;
}
function centeredBounds(size: Vec3, center: Vec3 = origin) {
  return new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(...center), new THREE.Vector3(...size));
}
function localAt(piece: Piece, at: Vec3): Vec3 {
  const [x, y, z] = piece.spec.assembledPos;
  return [at[0] - x, at[1] - y, at[2] - z];
}

class Assembly {
  readonly pieces: Piece[] = [];
  readonly stages: Stage[] = [];
  readonly recipe: ParametricVisualRecipe;
  readonly topSurface: Surface;
  readonly t: number;
  readonly material: Surface;
  readonly accent?: Surface;
  readonly shelfSurface: Surface;
  readonly supportSurface: Surface;
  readonly explodeScale: number;

  constructor(
    readonly item: IkeaCatalogItem,
    readonly blueprint: ParametricBlueprint,
    readonly w: number,
    readonly d: number,
    readonly h: number,
  ) {
    this.recipe = blueprint.recipe ?? {};
    this.material = finishToneToSurfaceKey(blueprint.finish);
    this.topSurface = this.recipe.topFinish ? finishToneToSurfaceKey(this.recipe.topFinish) : this.material;
    this.accent = blueprint.accentFinish ? finishToneToSurfaceKey(blueprint.accentFinish) : undefined;
    this.shelfSurface = blueprint.hasGlass ? 'glass' : this.material;
    this.supportSurface = this.accent ?? (['birch', 'oak', 'pine', 'walnut', 'bamboo'].includes(this.material) ? 'birchLight' : 'steel');
    this.t = Math.min(0.018, w / 16, d / 14, h / 16);
    this.explodeScale = THREE.MathUtils.clamp(Math.max(w, d, h) * 0.24, 0.14, 0.34);
  }

  piece(
    key: string,
    name: string,
    size: Vec3,
    at: Vec3,
    make: Piece['make'],
    options: Partial<PartSpec> = {},
    centerOffset?: Vec3,
  ): Piece {
    const id = `${this.item.id}-${key}`;
    const isHw = options.category === 'hardware';
    const piece: Piece = {
      spec: {
        id,
        name,
        enName: key.replace(/-/g, ' '),
        category: 'panel',
        iconKind: 'panel',
        dimensions: sizeOf(size),
        specDetail: isHw ? sizeOf(size) : compactCm(size),
        material: this.item.material,
        tip: `安装${name}前先对齐接缝和孔位。`,
        disassembleTip: `托住${name}，沿安装方向缓慢退出并保护边角。`,
        assembledPos: at,
        assembledRot: origin,
        stepIndex: -1,
        explodeOffset: [0, this.explodeScale * 0.65, this.explodeScale * 0.48],
        approachOffset: [0, 0.105, 0],
        ...options,
      } satisfies PartSpec,
      size,
      centerOffset,
      make,
    };
    this.pieces.push(piece);
    return piece;
  }

  shape(
    key: string,
    name: string,
    size: Vec3,
    at: Vec3,
    meshes: () => MeshSpec[],
    opts: Partial<PartSpec> = {},
    surface = this.material,
    centerOffset?: Vec3,
  ) {
    const piece = this.piece(
      key,
      name,
      size,
      at,
      (palette) => physicalPart(`${this.item.id}-${key}`, meshes(), surface, palette, opts.category !== 'hardware'),
      opts,
      centerOffset,
    );
    piece.getLayoutBounds = () => meshBounds(meshes());
    return piece;
  }

  board(
    key: string,
    name: string,
    size: Vec3,
    at: Vec3,
    opts: Partial<PartSpec> = {},
    profile?: Profile,
    extras?: () => MeshSpec[],
    surface = this.material,
    centerOffset?: Vec3,
  ): Board {
    if (key === 'top' || key === 'seat') {
      surface = this.recipe.topFinish && surface !== 'glass' ? this.topSurface : surface;
      if (this.recipe.roundedTop && !profile) {
        profile = roundedProfile(size[0], size[2], Math.min(size[0], size[2]) * .16);
      }
    }
    const bores: PanelBore[] = [];
    const piece = this.shape(
      key,
      name,
      size,
      at,
      () => {
        const geometry = profile
          ? createPanelGeometry(profile.outline, profile.rotation ? size[0] : size[1], bores, profile)
          : bores.length
            ? createPanelGeometry(rectangularOutline(size[0], size[2]), size[1], bores)
            : beveled(size);
        return [{ geometry }, ...(extras?.() ?? [])];
      },
      opts,
      surface,
      centerOffset,
    );
    // Drilling holes does not enlarge the board. Only the fitted geometry needs measuring.
    piece.getLayoutBounds = () => meshBounds(extras?.() ?? [], centeredBounds(size));
    return Object.assign(piece, { bores });
  }

  bore(part: Board, world: Vec3, axis: Axis, side: Sign, profile: PanelBore['profile']) {
    const mouth = localAt(part, world);
    const i = axisIndex[axis];
    mouth[i] = side * part.size[i] / 2;
    part.bores.push({ mouth, axis, side, profile });
  }

  screw(
    key: string,
    first: Board,
    receiver: Board,
    anchor: Vec3,
    axis: Axis,
    outward: Sign,
    code = '#105251',
    name = '内六角锁紧螺丝',
  ) {
    const i = axisIndex[axis];
    const thickness = first.size[i];
    const receiverThickness = receiver.size[i];
    const shaft = thickness + Math.min(0.023, receiverThickness * 0.60);
    const faceClearances = first.size.flatMap((dimension, axisIdx) => axisIdx === i ? [] : [
      dimension * 0.36,
      dimension / 2 - Math.abs(anchor[axisIdx] - first.spec.assembledPos[axisIdx]) - 0.00075,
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
    const isCam = code === '#118331';
    return this.piece(
      key,
      isCam ? '偏心锁扣' : name,
      [head * 2, shaft, head * 2],
      at,
      (palette) => {
        const screw = isCam
          ? buildCamFastener(palette, shaft, head)
          : createHexScrewGroup(shaft, palette.metal, palette.socket, palette.edge, head);
        screw.meshes.slice(-4).forEach((ring, index) => { ring.position.y = shaft * (0.42 + index * 0.15); });
        return finalizeBuiltPart(`${this.item.id}-${key}`, screw, false);
      },
      {
        category: 'hardware',
        iconKind: isCam ? 'cam-lock' : 'screw',
        ikeaCode: code,
        specDetail: isCam ? 'Ø 15 mm' : `M6 × ${Math.round(shaft * 1000)} mm`,
        material: '镀锌钢',
        assembledRot: faceRotation(axis, outward),
        screwAxis: axis,
        trayGroup: code,
        explodeOffset: along(axis, outward * Math.max(0.12, this.explodeScale * 0.62)),
        approachOffset: along(axis, outward * 0.076),
        tip: isCam ? '偏心轮箭头对准连接销，顺时针拧紧至卡停。' : '先送入几牙，再交替收紧同一处接缝的螺丝。',
        disassembleTip: '托住板件，沿螺丝轴线逐颗退出并把同型号螺丝收好。',
      },
    );
  }

  dowel(key: string, left: Board, right: Board, xy: Vec3, axis: Axis) {
    const i = axisIndex[axis];
    const length = Math.min(0.028, left.size[i] + right.size[i] - 0.008, left.size[i] * 1.8, right.size[i] * 1.8);
    const pos = [...xy] as Vec3;
    pos[i] = left.spec.assembledPos[i] + left.size[i] / 2;
    const boreDepth = length / 2 + 0.0005;
    const radius = Math.min(
      0.0042,
      ...left.size.filter((_, dim) => dim !== i).map((n) => n * 0.38),
      ...right.size.filter((_, dim) => dim !== i).map((n) => n * 0.38),
    );
    const pocket: PanelBore['profile'] = [[0, radius + 0.00025], [boreDepth, radius + 0.00025], [boreDepth, 0]];
    this.bore(left, pos, axis, 1, pocket);
    this.bore(right, pos, axis, -1, pocket);
    return this.piece(
      key,
      '定位木销',
      [radius * 2, length, radius * 2],
      pos,
      (palette) => finalizeBuiltPart(`${this.item.id}-${key}`, createDowelGroup(palette.dowel, palette.edge, length, radius), false, true),
      {
        category: 'hardware',
        iconKind: 'dowel',
        ikeaCode: '#101350',
        specDetail: `${Math.round(radius * 2000)} × ${Math.round(length * 1000)} mm`,
        material: '实木',
        trayGroup: '#101350',
        assembledRot: faceRotation(axis, -1),
        explodeOffset: along(axis, -Math.max(0.095, this.explodeScale * 0.48)),
        approachOffset: along(axis, -0.060),
        tip: '沿孔轴压入木销，留出另一端定位相邻板件。',
        disassembleTip: '沿孔轴缓慢拔出；卡紧的木销可原位保护后运输。',
      },
    );
  }

  stage(label: string, direction: string, undo: string, tip: string, ...tasks: Task[]) {
    const entry: Stage = { label, direction, undo, tip, tasks };
    this.stages.push(entry);
    return entry;
  }

  lateral(x: number): Partial<PartSpec> {
    const s = Math.sign(x);
    return {
      explodeOffset: [s * Math.max(0.18, this.explodeScale * 0.95), 0, 0],
      approachOffset: [s * 0.13, 0, 0],
    };
  }

  frontOut(distance?: number): Partial<PartSpec> {
    const dist = distance ?? Math.max(0.22, this.explodeScale * 1.05);
    return {
      explodeOffset: [0, 0.025, dist],
      approachOffset: [0, 0, 0.20],
    };
  }
}

const task = (pieces: Piece | Piece[], align?: Axis, interaction?: BuildInteractionKind): Task => ({
  pieces: Array.isArray(pieces) ? pieces : [pieces],
  align,
  interaction,
});
const legs = (w: number, d: number, inset: number) =>
  signs.flatMap((z) => signs.map((x) => ({ x: x * (w / 2 - inset), z: z * (d / 2 - inset) })));

// ---------------------------------------------------------------------------
// The same mounting footprints serve tables, short cabinet feet, and seat bases.
// Each assembly has its own bounds so the parts tray can lay it flat correctly.
function supportSet(a: Assembly, height: number, width = a.w, depth = a.d, key = 'base'): Piece[] {
  const style = a.recipe.legStyle ?? 'square', surface = a.accent ?? a.material;
  const metal = a.accent ?? 'metal', tube = Math.min(.031, width * .07, depth * .07, height * .23);
  const block = (dims: Vec3, pos: Vec3, finish?: Surface): MeshSpec => ({ geometry: beveled(dims), at: pos, surface: finish });
  const make = (i: number, name: string, size: Vec3, x: number, z: number, meshes: () => MeshSpec[], sites: number[][], thickness: number, finish = surface) => {
    const support = a.shape(key + '-' + i, name, size, [x, height / 2, z], meshes, {
      category: 'leg', iconKind: 'leg',
      explodeOffset: [Math.sign(x) * a.explodeScale * .62, -a.explodeScale * .35, Math.sign(z) * a.explodeScale * .42],
      approachOffset: [0, -.09, 0],
    }, finish);
    support.mountingFaces = sites.map(([dx, dz]) => ({ pos: [x + dx, height - thickness, z + dz], thickness }));
    return support;
  };
  if (style === 'pedestal') {
    const radius = Math.min(width, depth) * .37, plate = Math.min(height * .12, .024);
    return [make(0, '中央柱座', [radius * 2, height, radius * 2], 0, 0, () => [
      { geometry: new THREE.CylinderGeometry(radius * .94, radius, plate, 64), at: [0, (-height + plate) / 2, 0] },
      { geometry: new THREE.CylinderGeometry(radius * .17, radius * .22, height - plate * 2, 32) },
      { geometry: new THREE.CylinderGeometry(radius * .61, radius * .57, plate, 48), at: [0, (height - plate) / 2, 0] },
    ], signs.flatMap(x => signs.map(z => [x * radius * .30, z * radius * .30])), plate)];
  }
  if (style === 'plinth') {
    const w = width * .84, d = depth * .84, t = Math.min(a.t, w / 8, d / 8);
    const tab = Math.min(.04, w / 6, d / 6), plate = Math.min(height * .12, .005);
    const sites = signs.flatMap(x => signs.map(z => [x * (w / 2 - t - tab / 2), z * d * .30]));
    return [make(0, '内缩承重底座', [w, height, d], 0, 0, () => [
      ...signs.map(s => block([t, height, d], [s * (w - t) / 2, 0, 0])),
      ...signs.map(s => block([w - 2 * t, Math.min(height, .075), t], [0, (-height + Math.min(height, .075)) / 2, s * (d - t) / 2])),
      ...sites.map(([x, z]) => block([tab, plate, tab], [x, (height - plate) / 2, z], metal)),
    ], sites, plate)];
  }
  if (style === 'sled-metal' || style === 't-frame-desk') {
    const rising = style === 't-frame-desk', footD = depth * .84;
    const postW = Math.min(.085, width * .12), footH = Math.min(height * .13, .035);
    return signs.map((s, i) => make(i, rising ? '升降立柱钢架' : '雪橇钢管架', [postW, height, footD], s * width * .36, 0, () => [
      block([postW, footH, footD], [0, (footH - height) / 2, 0]),
      block([postW, footH, footD], [0, (height - footH) / 2, 0]),
      ...(rising ? [block([postW * .86, height * .58, postW], [0, -height * .16, 0]),
      block([postW * .67, height * .50, postW * .78], [0, height * .22, 0])] :
        signs.map(z => block([tube, height - 2 * footH, tube], [0, 0, z * (footD - tube) / 2]))),
    ], signs.map(z => [0, z * footD * .27]), footH, metal));
  }
  const diameter = Math.min(.055, width * .11, depth * .11, height * .40);
  const flare = style === 'splayed-round' ? Math.min(width, depth, height) * .09 : 0;
  const castor = style === 'casters', wheelR = Math.min(.031, height * .19, diameter * .68);
  return legs(width, depth, Math.min(width, depth) * .088 + flare / 2).map(({ x, z }, i) => {
    const dx = Math.sign(x) * flare, dz = Math.sign(z) * flare, wheelH = castor ? 2.65 * wheelR : 0;
    const name = { square: '方桌腿', 'tapered-round': '锥形圆腿', 'splayed-round': '外八圆腿', casters: '脚轮支腿' }[style];
    const topX = -dx / 2, topZ = -dz / 2;
    const holeX = topX - Math.sign(x) * diameter * .88;
    const tabT = Math.min(.005, height * .07);
    return make(i, name, [diameter * 2.5 + flare, height, Math.max(diameter, wheelR * 2) + flare], x, z, () => {
      const straight = height - wheelH - tabT;
      const geometry = style === 'square' ? beveled([diameter, straight, diameter]) :
        new THREE.CylinderGeometry(diameter / 2, diameter * (castor ? .48 : .31), straight, 28);
      if (flare) {
        const positions = geometry.attributes.position;
        for (let v = 0;v < positions.count;v++) {
          const f = -positions.getY(v) / straight;
          positions.setX(v, positions.getX(v) + dx * f); positions.setZ(v, positions.getZ(v) + dz * f);
        }
        geometry.computeVertexNormals();
      }
      const meshes: MeshSpec[] = [{ geometry, at: [0, (wheelH - tabT) / 2, 0] }];
      if (castor) meshes.push(
        { geometry: new THREE.CylinderGeometry(wheelR, wheelR, wheelR * .72, 28).rotateZ(Math.PI / 2), at: [0, wheelR - height / 2, 0], surface: 'rubber' },
        ...signs.map(s => block([wheelR * .18, wheelR * 1.52, wheelR * .66], [s * wheelR * .45, wheelR * 1.63 - height / 2, 0], metal)),
        block([diameter * .81, wheelR * .43, diameter * .81], [0, wheelH - wheelR * .2 - height / 2, 0], metal));
      meshes.push(block([diameter * 1.88, tabT, diameter],
        [(topX + holeX) / 2, (height - tabT) / 2, topZ], metal));
      return meshes;
    }, [[holeX, topZ]], tabT);
  });
}

function mountingScrews(a: Assembly, supports: Piece[], prefix: string) {
  return supports.flatMap(p => p.mountingFaces ?? []).map(({ pos: [x, y, z], thickness }, i) => {
    const shaft = thickness + .012;
    const id = prefix + '-' + i;
    return a.piece(id, '内六角锁紧螺丝', [.0124, shaft, .0124], [x, y - .0018, z], palette =>
      finalizeBuiltPart(a.item.id + '-' + id, createHexScrewGroup(shaft, palette.metal, palette.socket, palette.edge), false),
      {
        category: 'hardware', iconKind: 'screw', screwAxis: 'y', ikeaCode: '#105251', approachOffset: [0, -.08, 0],
        explodeOffset: [0, -.15, 0], material: '钢',
      });
  });
}

function tableFittings(a: Assembly, under: number, top: number) {
  const { w, d, t } = a, r = a.recipe, pieces: Piece[] = [];
  if (r.hasApron) {
    const ht = Math.min(.074, under * .18), width = w * .81, depth = d * .81;
    pieces.push(a.shape('apron', '桌下围裙横梁', [width, ht, depth], [0, under - ht / 2, 0], () => [
      ...signs.map(s => box([width, ht, t], [0, 0, s * (depth - t) / 2])),
      ...signs.map(s => box([t, ht, depth - 2 * t], [s * (width - t) / 2, 0, 0])),
    ], { category: 'rail', iconKind: 'rail-pair', explodeOffset: [0, -.015, 0] }, a.accent ?? a.material));
  }
  if (r.hasCableTray) {
    const width = w * .55, depth = Math.min(.12, d * .22), ht = Math.min(.072, under * .18);
    pieces.push(a.shape('cable-tray', '桌下理线槽', [width, ht, depth], [0, under - ht / 2, -d * .31], () => [
      box([width, .003, depth], [0, -ht / 2 + .0015, 0]),
      ...signs.map(s => box([width - .006, ht * .44 - .003, .003], [0, -ht * .28 + .0015, s * (depth - .003) / 2])),
      ...signs.map(s => box([.003, ht - .003, depth], [s * (width - .003) / 2, .0015, 0])),
    ], { category: 'rail', iconKind: 'rail-pair', explodeOffset: [0, -.10, -.14] }, 'metal'));
  }
  if (r.hasMonitorRiser) {
    const ht = Math.min(.12, under * .17), depth = d * .31, width = w * .70;
    pieces.push(a.shape('monitor-riser', '显示器增高架', [width, ht, depth], [0, top + ht / 2, -d * .27], () => [
      { geometry: beveled([width, t, depth]), at: [0, (ht - t) / 2, 0], surface: a.topSurface },
      ...signs.map(s => box([t, ht - t, depth * .84], [s * width * .42, -t / 2, 0])),
    ], { iconKind: 'panel-wide', explodeOffset: [0, a.explodeScale + .14, 0] }, a.accent ?? a.material));
  }
  if (pieces.length) a.stage('安装桌面附件', '对齐各支承面后依次安装。', '清空附件，托住两端卸下。', '确认各接头贴实。', ...pieces.map(p => task(p, 'x')));
}

function recipeTable(a: Assembly, roundTray: boolean) {
  const { w, d, h, t } = a, r = a.recipe, desk = a.blueprint.archetype === 'office-desk';
  const th = Math.min(desk ? .032 : .038, h * .10);
  const surfaceY = r.hasMonitorRiser ? h - Math.min(.12, (h - th) * .17 / 1.17) : h;
  const under = surfaceY - th;
  const rounded = r.roundedTop ?? roundTray;
  const oval = rounded && !desk && (roundTray || Math.abs(w - d) < Math.min(w, d) * .30 || r.legStyle === 'pedestal');
  const profile: Profile = oval ? { outline: Array.from({ length: 80 }, (_, i) => [w * .5 * Math.cos(i * Math.PI / 40), d * .5 * Math.sin(i * Math.PI / 40)]) } :
    roundedProfile(w, d, Math.min(w, d) * (rounded ? .15 : .012));
  const grommet = Math.min(.025, w * .04, d * .065);
  const top = a.board('top', desk ? '长桌面' : '厚桌面', [w, th, d], [0, surfaceY - th / 2, 0], { iconKind: desk ? 'desk' : 'panel-wide', explodeOffset: [0, a.explodeScale, 0] }, profile,
    () => {
      const fittings: MeshSpec[] = [];
      if (r.hasCableTray) fittings.push({
geometry: new THREE.TorusGeometry(grommet, .002, 8, 32).rotateX(Math.PI / 2),
        at: [0, th / 2, -d * .32], surface: 'rubber'
});
      if (roundTray && rounded) {
        const rim = new THREE.Shape(), hole = new THREE.Path();
        rim.absellipse(0, 0, w / 2, d / 2, 0, Math.PI * 2, false, 0);
        hole.absellipse(0, 0, w / 2 - .004, d / 2 - .004, 0, Math.PI * 2, true, 0);
        rim.holes.push(hole);
        fittings.push({
geometry: new THREE.ExtrudeGeometry(rim, { depth: Math.min(.016, h * .035), bevelEnabled: false, curveSegments: 36 }).rotateX(-Math.PI / 2),
          at: [0, th / 2, 0], surface: a.accent ?? a.topSurface
});
      }
      return fittings;
    },
    a.blueprint.hasGlass ? 'glass' : a.topSurface);
  if (r.hasCableTray) profile.throughSlot = Array.from({ length: 32 }, (_, i) => [grommet * Math.cos(i * Math.PI / 16), -d * .32 + grommet * Math.sin(i * Math.PI / 16)]);
  const footprint = oval && r.legStyle !== 'pedestal' ? .80 : 1;
  const supports = supportSet(a, under, w * footprint, d * footprint);
  const inverted = { pos: [0, surfaceY, 0] as Vec3, rot: [Math.PI, 0, 0] as Vec3 };
  a.stage('放平桌面', '将桌面正面垫在软布上。', '包好桌面边缘。', '先确认支架接合面。', task(top, 'x')).stagePose = inverted;
  a.stage('安装桌下支架', '将支架安装面贴合桌底。', '扶住支架后松开连接处。', '各支点同时着地。', task(supports, 'y')).stagePose = inverted;
  const mounts = mountingScrews(a, supports, 'mount-screw');
  a.stage('紧固桌面支架', '将接合处的锁紧螺丝依次带入，交替收紧。', '托稳支架后退出螺丝。', '各处贴紧后，扶住桌面与支架一起翻正。', task(mounts)).stagePose = inverted;
  const n = count(a.blueprint.drawers, 0, 0, 6), doorCount = count(r.doors, 0, 0, 4);
  if (n) {
    const dw = w * .83 / n, dh = Math.min(h * .20, .14);
    const drawers = Array.from({ length: n }, (_, i) => drawer(a, 'drawer-' + i, '抽屉 ' + (i + 1), dw - .004, dh, d * .72, [(i - (n - 1) / 2) * dw, under - dh / 2 - .004, d * .04], a.explodeScale + i * .045));
    const runners = a.shape('drawer-guides', '抽屉导轨', [w * .83, dh, d * .72], [0, under - dh / 2, d * .04], () =>
      Array.from({ length: n + 1 }, (_, i) => box([.007, dh, d * .72], [(i - n / 2) * dw, 0, 0], 'metal')), { category: 'rail', iconKind: 'rail-pair', explodeOffset: [0, -.07, -.10] });
    a.stage('安装抽屉导轨', '将滑轨贴在桌面下方，再推入抽屉。', '先抽出抽屉，再取下导轨。', '检查轨距。', task(runners), task(drawers, undefined, 'slide-track'));
  }
  const ns = count(a.blueprint.shelves, a.blueprint.hasLowerShelf ? 1 : 0, 0, 5);
  if (ns && a.blueprint.hasLowerShelf !== false) {
    const shelves = Array.from({ length: ns }, (_, i) => a.board('lower-shelf-' + i, '下层储物板 ' + (i + 1), [w * .80, t, d * .76],
      [0, under * (i + 1) / (ns + 1) * (n ? .75 : 1), 0], { iconKind: 'panel-wide', ...a.frontOut() }, undefined, undefined, a.shelfSurface));
    a.stage('滑入下层储物板', '将层板对准支点推入。', '向前抬出各层板。', '确认层板平稳。', task(shelves, undefined, 'slide-track'));
  }
  if (r.openBack === false && !doorCount && (n || ns)) {
    const backH = under * .70;
    const back = a.board('back', '柜体背板', [w * .78, backH, .005], [0, under - backH / 2, -d * .365], { iconKind: 'back-panel', explodeOffset: [0, 0, -a.explodeScale] });
    a.stage('安放背板', '将背板固定在收纳区后侧。', '清空层板后抽出背板。', '检查后缘齐平。', task(back));
  }
  if (doorCount) tableEnclosure(a, doorCount, under * (n ? .65 : .78));
  tableFittings(a, under, surfaceY);
}

// Archetype 1: Four-leg Table
// ---------------------------------------------------------------------------
function fourLegTable(a: Assembly) {
  const { w, h, d } = a;
  const topT = Math.min(0.042, h * 0.16);
  const legW = Math.min(0.055, w / 6, d / 6);
  const legH = h - topT;
  const top = a.board('top', '厚桌面', [w, topT, d], [0, h - topT / 2, 0], {
    iconKind: 'panel-wide',
    explodeOffset: [0, Math.max(0.16, a.explodeScale * 0.8), 0],
    tip: '桌面底部四孔朝向方腿，翻转前先铺软垫。',
  }, roundedProfile(w, d, Math.min(0.012, w / 17, d / 17)));
  const cornerPositions = legs(w, d, legW * 0.63);
  const padH = Math.min(0.005, legH * 0.06);
  const tableLegs = cornerPositions.map(({ x, z }, i) => a.board(
    `leg-${i + 1}`,
    `方桌腿 ${i + 1}`,
    [legW, legH - padH, legW],
    [x, (legH + padH) / 2, z],
    {
      category: 'leg',
      iconKind: 'leg',
      explodeOffset: [Math.sign(x) * a.explodeScale * 0.78, -a.explodeScale * 0.35, Math.sign(z) * a.explodeScale * 0.78],
      approachOffset: [0, -0.10, 0],
    },
    undefined,
    () => [box([legW, padH, legW], [0, -legH / 2, 0], 'rubber')],
    a.supportSurface,
  ));
  const bolts = cornerPositions.map(({ x, z }, i) => {
    const key = `hanger-bolt-${i + 1}`;
    const at: Vec3 = [x, legH, z];
    const profile: PanelBore['profile'] = [[0, 0.0052], [0.0275, 0.0052], [0.0275, 0]];
    a.bore(top, at, 'y', -1, profile);
    a.bore(tableLegs[i], at, 'y', 1, profile);
    return a.piece(
      key,
      '双头螺杆',
      [0.0097, 0.052, 0.0097],
      at,
      (palette) => finalizeBuiltPart(`${a.item.id}-${key}`, createDoubleEndedBoltGroup(0.048, palette.metal, palette.edge), false),
      {
        category: 'hardware',
        iconKind: 'double-bolt',
        ikeaCode: '#104321',
        specDetail: 'M8 × 50 mm',
        material: '镀锌钢',
        trayGroup: '#104321',
        screwAxis: 'y',
        explodeOffset: [Math.sign(x) * 0.06, -a.explodeScale * 0.55, Math.sign(z) * 0.06],
        approachOffset: [0, -0.08, 0],
      },
    );
  });

  const inverted = { pos: [0, h, 0] as Vec3, rot: [Math.PI, 0, 0] as Vec3 };
  a.stage('辨认桌面的四个安装孔', '将桌面放在软垫上，找出底面四个安装孔。', '给桌面四角套护角后平放。', '先扫掉保护垫上的硬屑。', task(top, 'x')).stagePose = inverted;
  a.stage('拧入四枚双头螺杆', '扶直螺杆旋入桌面底孔，留出相同的外露长度。', '拔出松动螺杆装袋，牢靠的可以套保护帽。', '阻力异常时先回退找正螺牙。', task(bolts)).stagePose = inverted;
  a.stage('旋入两条前腿', '让前腿带孔的一端套上螺杆，旋至接缝贴合。', '沿腿轴慢慢旋下两条前腿。', '护住方腿棱角，拧紧后让外侧面齐平。', task(tableLegs.slice(2), 'x')).stagePose = inverted;
  a.stage('旋入两条后腿', '依次装上两条后腿，对齐四脚。', '把桌面倒扣在软垫上，再旋下两条后腿。', '只托桌面翻转，翻正后逐角试压。', task(tableLegs.slice(0, 2), 'z')).stagePose = inverted;
  if (a.blueprint.hasLowerShelf) {
    const span = w - legW * 2.26;
    const deck = a.board('lower-shelf', '下层储物板', [span, a.t, d - legW * 0.26], [0, h * 0.27, 0], {
      iconKind: 'panel-wide',
      ...a.frontOut(),
    }, undefined, undefined, a.blueprint.hasGlass ? 'glass' : a.accent ?? a.material);
    a.stage('滑入下层储物板', '由桌前把储物板送进两侧方腿之间并沿接口推平。', '清空下层，托住储物板并向前移出。', '装好后检查四角是否在同一水平面。', task(deck, 'x', 'slide-track')).stagePose = uprightPose;
  }
}

// ---------------------------------------------------------------------------
// Archetype 2: Step Stool
// ---------------------------------------------------------------------------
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
  const sides = signs.map((s, i) => a.board(`side-${i}`, i ? '右梯形侧框' : '左梯形侧框', [sideT, sideH, d], [s * sideX, sideH / 2, 0], {
    iconKind: i ? 'frame-right' : 'frame-left',
    category: 'frame',
    ...a.lateral(s),
  }, {
    outline: profile, rotation: new THREE.Euler(0, 0, Math.PI / 2),
  }, undefined, a.accent ?? a.material));
  const rails = [
    a.board('rail-rear', '后侧承重横档', [inside, railH, t * 1.4], [0, h * 0.34, -d * 0.29], {
      iconKind: 'rail-pair', category: 'rail', explodeOffset: [0, 0.04, -a.explodeScale * 0.85],
    }),
    a.board('rail-front', '前侧承重横档', [inside, railH, t * 1.4], [0, lowerY - (railH + t) / 2, d * 0.21], {
      iconKind: 'rail-pair', category: 'rail', explodeOffset: [0, 0.04, a.explodeScale * 0.85],
    }),
  ];
  const foot = a.board('lower-tread', '下踏板', [inside, t, d * 0.37], [0, lowerY, d * 0.22], {
    iconKind: 'step-lower', category: 'step', ...a.frontOut(),
  });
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
  }, { iconKind: 'step-top', category: 'step', explodeOffset: [0, a.explodeScale * 0.95, 0] }, a.topSurface);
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

// ---------------------------------------------------------------------------
// Archetype 3: Cube Grid Shelf (KALLAX-style)
// ---------------------------------------------------------------------------
function cubeGrid(a: Assembly) {
  const { w, h, d, t } = a;
  const frame = Math.min(0.038, w * 0.10, h * 0.10);
  const span = w - frame * 2;
  const available = h - frame * 2;
  const cols = count(a.blueprint.cols, 2, 1, Math.max(1, Math.min(6, Math.floor(span / 0.055))));
  const rows = count(a.blueprint.rows, 2, 1, Math.max(1, Math.min(6, Math.floor(available / 0.055))));
  const cellW = (span - (cols - 1) * t) / cols;
  const cellH = (available - (rows - 1) * t) / rows;
  const top = a.board('top', '厚顶框', [w, frame, d], [0, h - frame / 2, 0], {
    iconKind: 'panel-wide', explodeOffset: [0, a.explodeScale * 0.9, 0],
  });
  const base = a.board('bottom', '厚底框', [w, frame, d], [0, frame / 2, 0], {
    iconKind: 'panel-wide', explodeOffset: [0, -a.explodeScale * 0.6, 0],
  });
  const sides = signs.map((s, i) => a.board(`side-${i}`, i ? '右厚框板' : '左厚框板', [frame, available, d], [s * (w - frame) / 2, h / 2, 0], {
    iconKind: 'panel-tall', ...a.lateral(s),
  }, undefined, undefined, a.accent ?? a.material));
  const horizontals = Array.from({ length: rows - 1 }, (_, r) => a.board(
    `horizontal-${r}`,
    `贯通横隔板 ${r + 1}`,
    [span, t, d - 0.004],
    [0, frame + (r + 1) * (cellH + t) - t / 2, 0],
    { iconKind: 'panel-wide', ...a.frontOut(a.explodeScale * 0.72 + r * 0.035) },
    undefined,
    undefined,
    a.shelfSurface,
  ));
  const verticals = Array.from({ length: rows }, (_, r) => Array.from({ length: cols - 1 }, (_, c) => a.board(
    `vertical-${r}-${c}`,
    `第 ${r + 1} 层竖隔板 ${c + 1}`,
    [t, cellH, d - 0.004],
    [-span / 2 + (c + 1) * (cellW + t) - t / 2, frame + r * (cellH + t) + cellH / 2, 0],
    { iconKind: 'panel', ...a.frontOut(a.explodeScale * 1.15 + c * 0.055) },
    undefined,
    undefined,
    a.accent ?? a.material,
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

// ---------------------------------------------------------------------------
// Archetype 4: Tall Bookcase
// ---------------------------------------------------------------------------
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
  const sides = signs.map((s, i) => a.board(
    `side-${i}`,
    i ? '右高侧板' : '左高侧板',
    [t, h, d],
    [s * (w - t) / 2, h / 2, 0],
    { iconKind: 'panel-tall', ...a.lateral(s) },
    { outline: groove(s === 1 ? -1 : 1) },
    undefined,
    a.accent ?? a.material,
  ));
  const rotation = new THREE.Euler(0, 0, Math.PI / 2);
  const base = a.board('bottom', '柜体底板', [inner, t, d], [0, baseY, 0], {
    iconKind: 'panel-wide', explodeOffset: [0, -a.explodeScale * 0.55, 0],
  }, { outline: groove(1), rotation });
  const top = a.board('top', '柜体顶板', [inner, t, d], [0, topY, 0], {
    iconKind: 'panel-wide', explodeOffset: [0, a.explodeScale * 0.85, 0],
  }, { outline: groove(-1), rotation });
  const kick = a.board('kick', '内缩前踢脚板', [inner, kickH, t], [0, kickH / 2, d / 2 - t * 1.45], {
    iconKind: 'plinth', ...a.frontOut(a.explodeScale * 0.65),
  });
  const span = h - kickH - t * 2;
  const fixedIndex = Math.floor(shelfCount / 2);
  const shelves = Array.from({ length: shelfCount }, (_, i) => a.board(
    `shelf-${i}`,
    `搁板 ${i + 1}`,
    [inner - (i === fixedIndex ? 0 : 0.002), t, d - 0.027],
    [0, kickH + t + span * (i + 1) / (shelfCount + 1), 0.008],
    { iconKind: 'panel-wide', ...a.frontOut(a.explodeScale * 0.78 + i * 0.045) },
    undefined,
    undefined,
    i === fixedIndex ? a.material : a.shelfSurface,
  ));
  const pegs = shelves.filter((_, i) => i !== fixedIndex).flatMap((shelf, i) =>
    sides.flatMap((side, j) => [-d * 0.27, d * 0.27].map((z, k) => {
      const innerFace = -signs[j] as Sign;
      const x = signs[j] * inner / 2;
      const y = shelf.spec.assembledPos[1] - t / 2 - 0.00275;
      const at: Vec3 = [x, y, z];
      for (const offset of [-0.024, 0, 0.024]) {
        a.bore(side, [x, y + offset, z], 'x', innerFace, [[0, 0.003], [0.006, 0.003], [0.006, 0]]);
      }
      return a.shape(
        `shelf-peg-${i}-${j}-${k}`,
        '金属层板托钉',
        [0.011, 0.0055, 0.0055],
        at,
        () => [{
          geometry: new THREE.CylinderGeometry(0.00275, 0.00275, 0.011, 16).rotateZ(Math.PI / 2),
        }],
        {
          category: 'hardware',
          iconKind: 'shelf-pin',
          specDetail: 'Ø 5 mm',
          trayGroup: 'shelf-pin',
          material: '镀锌钢',
          explodeOffset: [innerFace * 0.06, 0, a.explodeScale * 0.5],
          approachOffset: [innerFace * 0.03, 0, 0],
        },
        'metal',
      );
    })));
  const backH = h - kickH - t * 2 + 0.008;
  const back = a.board('back', '滑入式薄背板', [inner + 0.008, backH, 0.0035], [0, (topY + baseY) / 2, backZ], {
    iconKind: 'back-panel',
    explodeOffset: [0, 0.08, -Math.max(0.20, a.explodeScale * 0.9)],
    approachOffset: [0, Math.min(0.5, h * 0.35), 0],
  });
  const middle = shelves[fixedIndex];
  const screws = [base, middle, top].flatMap((panel, i) => sides.map((side, j) =>
    a.screw(`screw-${i}-${j}`, side, panel, panel.spec.assembledPos, 'x', signs[j], '#118331')));

  const flatOnBack = h >= 1.15 ? { pos: [0, d / 2, h / 2] as Vec3, rot: [-Math.PI / 2, 0, 0] as Vec3 } : uprightPose;
  a.stage('合起左右侧板和下部框架', '让后槽朝向同一侧，从底板下装踢脚板，对齐左右高侧板。', '平放柜体后分离左右长板，包住底板和踢脚板。', '带长槽的一边始终在柜后。', task([base, kick], 'x'), task(sides, 'y')).stagePose = flatOnBack;
  a.stage('沿后槽滑入背板', '使背板左右同时入槽，推到底板槽口。', '揭开顶板后，沿槽平直抽出背板。', '薄背板遇到阻力时先退一下再对齐。', task(back, 'y', 'slide-track')).stagePose = flatOnBack;
  a.stage('合上顶板和中层隔板', '抬平顶板扣住后槽，把中层隔板滑进对应锁孔。', '先提离顶板，再托住中层隔板从前方取出。', '中层孔位锁紧前应与两侧齐平。', task([top, middle], 'x')).stagePose = flatOnBack;
  a.stage('锁紧柜体偏心轮', '将偏心轮的箭头对准连接销，再逐个转到止位。', '先清空书架，再放到垫布上回转释放六枚偏心轮。', '按实物安装说明完成墙面防倾倒固定后再使用。', task(screws)).stagePose = flatOnBack;
  const adjustable = shelves.filter((shelf) => shelf !== middle);
  if (adjustable.length) {
    // Keep buildTasks comfortable (~8-14 tasks): group shelves in pairs if > 4
    const shelfTasks: Task[] = adjustable.length > 4
      ? [task(adjustable.slice(0, Math.ceil(adjustable.length / 2))), task(adjustable.slice(Math.ceil(adjustable.length / 2)))]
      : adjustable.map((shelf) => task(shelf));
    a.stage('逐层放入搁板', '由下至上将剩余搁板放平并检查前缘。', '将剩余搁板从高到低依次向前抬出。', '四角应在同一水平线上。', task(pegs, undefined, 'click-latch'), ...shelfTasks).stagePose = uprightPose;
  } else {
    const closing = a.stages.splice(2, 1)[0];
    a.stages.splice(2, 0,
      { ...closing, label: '合上顶板', tasks: [task(top, 'x')] },
      { ...closing, label: '安放中层隔板', tasks: [task(middle, 'x')] },
    );
  }
}

// ---------------------------------------------------------------------------
// Shared Drawer & CaseBox builders
// ---------------------------------------------------------------------------
// Fronts use XY outlines so finger notches pass through the actual panel.
function frontGeometry(w: number, h: number, t: number, style: ParametricVisualRecipe['handleStyle']) {
  if (style === 'bevel') {
    const section = new THREE.Shape();
    const relief = Math.min(t * .82, h * .20);
    section.moveTo(-t / 2, -h / 2); section.lineTo(t / 2, -h / 2);
    section.lineTo(t / 2, h / 2 - relief); section.lineTo(t / 2 - relief, h / 2);
    section.lineTo(-t / 2, h / 2); section.closePath();
    return new THREE.ExtrudeGeometry(section, { depth: w, bevelEnabled: false })
      .translate(0, 0, -w / 2).rotateY(-Math.PI / 2);
  }
  if (style !== 'cutout') return beveled([w, h, t], .004);
  const face = new THREE.Shape(), r = Math.min(w * .18, .055), dip = Math.min(h * .23, r * .55);
  face.moveTo(-w / 2, -h / 2); face.lineTo(w / 2, -h / 2); face.lineTo(w / 2, h / 2);
  face.lineTo(r, h / 2); face.bezierCurveTo(r * .76, h / 2, r * .75, h / 2 - dip, 0, h / 2 - dip);
  face.bezierCurveTo(-r * .75, h / 2 - dip, -r * .76, h / 2, -r, h / 2);
  face.lineTo(-w / 2, h / 2); face.closePath();
  return new THREE.ExtrudeGeometry(face, { depth: t, bevelEnabled: false, curveSegments: 16 }).translate(0, 0, -t / 2);
}

function handleMeshes(style: ParametricVisualRecipe['handleStyle'], x: number, y: number,
  z: number, length: number, reach: number, vertical = false): MeshSpec[] {
  if (style === 'knob') {
    const radius = Math.min(length / 4, .012);
    return [{ geometry: new THREE.SphereGeometry(1, 18, 12).scale(radius, radius, reach * .65), at: [x, y, z + reach * .83], surface: 'metal' },
    box([radius, radius, reach * .53], [x, y, z + reach * .265], 'metal')];
  }
  if (style !== 'bar') return [];
  const width = Math.min(length * .15, .009);
  return [{ geometry: beveled(vertical ? [width, length, width] : [length, width, width]), at: [x, y, z + reach], surface: 'metal' },
  ...signs.map(k => box([width * .7, width * .7, reach], [x + (vertical ? 0 : k * length * .37),
  y + (vertical ? k * length * .37 : 0), z + reach / 2], 'metal'))];
}

function drawer(
  a: Assembly,
  key: string,
  name: string,
  w: number,
  height: number,
  depth: number,
  at: Vec3,
  delta: number,
) {
  const thin = Math.min(0.009, w * 0.08, height * 0.13);
  const frontT = Math.min(0.017, depth * 0.13);
  const handleD = Math.min(0.009, frontT * 0.62);
  const bodyW = w - 0.018;
  const bodyD = depth - frontT - handleD;
  const bodyH = height * 0.72;
  const underside = -height / 2 + thin;
  const bottomSize: Vec3 = [bodyW, thin, bodyD];
  const frontZ = depth / 2 - handleD - frontT / 2;
  const bodyZ = -depth / 2 + bodyD / 2;
  const pullW = Math.min(w * 0.36, 0.18);
  return a.shape(
    key,
    name,
    [w, height, depth],
    at,
    () => [
      { geometry: frontGeometry(w, height, frontT, a.recipe.handleStyle), at: [0, 0, frontZ] },
      box(bottomSize, [0, underside + thin / 2, bodyZ], 'matteWhite'),
      ...signs.map((s) => box([thin, bodyH, bodyD], [s * (bodyW - thin) / 2, underside + thin + bodyH / 2, bodyZ], 'matteWhite')),
      box([bodyW - 2 * thin, bodyH, thin], [0, underside + thin + bodyH / 2, bodyZ - (bodyD - thin) / 2], 'matteWhite'),
      ...handleMeshes(a.recipe.handleStyle ?? 'bar', 0, height * .16, frontZ + frontT / 2, pullW, handleD),
      // Drawer side runner rails
      ...signs.map((s) => box([0.004, 0.007, bodyD * 0.86], [s * (bodyW / 2 + 0.002), underside + thin + bodyH * 0.45, bodyZ], 'metal')),
    ],
    { iconKind: 'drawer-unit', ...a.frontOut(delta) },
    a.accent ?? a.material,
  );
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
  const base = a.board('bottom', '柜体底板', [w, t, d], [0, floor + t / 2, 0], {
    // The recessed base drops to the floor; draw the board forward above it.
    iconKind: 'panel-wide', explodeOffset: floor > 0 ? [0, 0, .08] : [0, -a.explodeScale * .55, 0],
  });
  const top = a.board('top', '柜体顶板', [w, t, d], [0, h - t / 2, 0], {
    iconKind: 'panel-wide', explodeOffset: [0, a.explodeScale * 0.85, 0],
  });
  const sides = signs.map((s, i) => a.board(
    `side-${i}`,
    i ? '右侧板' : '左侧板',
    [t, hSide, d],
    [s * (w - t) / 2, sidePosY, 0],
    { iconKind: 'panel-tall', ...a.lateral(s) },
    slideBack && !a.recipe.openBack ? groove(s === 1 ? -1 : 1) : undefined,
    () => railHeights.map((y) => box([0.0055, 0.008, d * 0.78], [-s * (t / 2 + 0.00275), y - sidePosY, 0], 'metal')),
  ));
  const back = a.recipe.openBack ? undefined : a.board(
    'back',
    '柜体背板',
    [span + (slideBack ? 0.008 : 0), hSide, slideBack ? 0.0035 : 0.006],
    [0, sidePosY, slideBack ? backZ : -(d - 0.006) / 2],
    {
      iconKind: 'back-panel',
      explodeOffset: [0, 0.04, -Math.max(0.18, a.explodeScale * 0.85)],
      approachOffset: slideBack ? [0, Math.min(0.45, h * 0.52), 0] : [0, 0, -0.13],
    },
  );
  const screws = [base, top].flatMap((panel, i) => sides.map((side, j) => {
    const cam = a.screw(`screw-${i}-${j}`, panel, side, [side.spec.assembledPos[0], 0, d * .20], 'y', signs[i], '#118331', '偏心锁扣');
    // Leave the lower fittings in the clearance opened by the outgoing side
    // panel: the workbench floor stops a downward-only fastener at the base.
    cam.spec.explodeOffset = [side.spec.explodeOffset[0] * .48, panel.spec.explodeOffset[1] + signs[i] * .065, 0];
    return cam;
  }));
  return { span, hSide, base, top, sides, back, screws, sidePosY };
}

// ---------------------------------------------------------------------------
// Archetype 5: Drawer Chest
// ---------------------------------------------------------------------------
function drawerChest(a: Assembly) {
  const { h, d, w, t } = a;
  const kickH = Math.min(0.055, h * 0.085);
  const n = count(a.blueprint.drawers, h < 0.56 ? 3 : h < 0.85 ? 4 : h < 1.15 ? 5 : 6, 1, Math.max(1, Math.min(8, Math.floor((h - kickH - 2 * t) / 0.046))));
  const clear = 0.004;
  const usable = h - kickH - 2 * t - (n + 1) * clear;
  const heights = Array.from({ length: n }, (_, i) => (i === n - 1 && n > 2 ? 0.78 : 1));
  const weights = heights.reduce((sum, v) => sum + v, 0);
  const rows = heights.map((v, i) => {
    const height = (v / weights) * usable;
    const low = kickH + t + clear * (i + 1) + (heights.slice(0, i).reduce((sum, weight) => sum + weight, 0) / weights) * usable;
    const thin = Math.min(0.009, (w - t * 2 - 0.004) * 0.08, height * 0.13);
    return { y: low + height / 2, height, rail: low + thin * 2 + height * 0.72 * 0.45 };
  });
  const shell = caseBox(a, kickH, rows.map(({ rail }) => rail));
  const plinth = a.recipe.legStyle ? supportSet(a,kickH) : [a.board('kick', '内缩前踢脚板', [w - t * 2, kickH, t], [0, kickH / 2, d / 2 - t * 1.35], {
    iconKind: 'plinth',
    ...a.frontOut(a.explodeScale * 0.58),
  })];
  const drawers = rows.map(({ y, height }, i) => drawer(
    a,
    `drawer-${i}`,
    `第 ${i + 1} 层抽屉`,
    shell.span - 0.004,
    height,
    d - 0.022,
    [0, y, 0.011],
    a.explodeScale * 0.88 + i * 0.075,
  ));
  a.stage('摆好底板', '在软垫上放平底板并装好前踢脚板，沉孔朝向柜体外侧。', '托住底板平移出来，保护四角。', '先确认前后方向。', task([shell.base, ...plinth], 'x'));
  a.stage('合起带轨侧板', '左右轨口都朝前，分别对准底板端孔。', '沿侧板的定位方向拉开接缝。', '同一层的滑轨应在同一高度。', task(shell.sides, 'y'));
  if (!shell.back) a.stage('合上顶板', '将顶板盖在两块侧板上。', '托住顶板抬起。', '前缘对齐后锁紧。', task(shell.top, 'x'));
  else a.stage('安放背板和顶板', '把背板送进两侧之间，再盖合顶板。', '揭开顶板，托住背板从后面平移退出。', '不要让背板高出侧板顶面。', task([shell.back, shell.top], 'x'));
  a.stage('旋紧四枚柜体偏心轮', '让上下四枚偏心轮对准连接销，逐个转到止位。', '把柜体放稳后回转释放上下偏心轮。', '接缝齐平后再把螺丝头收进沉孔。', task(shell.screws));
  const split = Math.max(1, Math.ceil(n / 2));
  const firstDrawers = n === 1 ? [] : drawers.slice(0, split);
  if (firstDrawers.length) {
    const lowerTasks = firstDrawers.length > 3 ? [task(firstDrawers, undefined, 'slide-track')] : firstDrawers.map((piece) => task(piece, undefined, 'slide-track'));
    a.stage('从下方滑入深抽屉', '托住抽屉底部，让两侧同时进入下面的轨道。', '空抽屉平拉至止挡，松开卡扣后抽出。', '轨道一侧卡住就退出重新对正。', ...lowerTasks);
  } else {
    const rails = a.stages[1];
    a.stages.splice(
      1,
      1,
      { ...rails, label: '装左侧滑轨板', tasks: [task(shell.sides[0], 'y')] },
      { ...rails, label: '装右侧滑轨板', tasks: [task(shell.sides[1], 'y')] },
    );
  }
  const upperDrawers = drawers.slice(firstDrawers.length);
  const upperTasks = upperDrawers.length > 3 ? [task(upperDrawers, undefined, 'slide-track')] : upperDrawers.map((piece) => task(piece, undefined, 'slide-track'));
  a.stage('滑入其余抽屉并试拉', '从较低的空位开始滑入抽屉，依次检查止挡和闭合缝。', '从最高一只开始拉出，托住抽屉再松开左右卡扣。', '搬家前清空抽屉，每只单独包好。', ...upperTasks);
}

// ---------------------------------------------------------------------------
// Archetype 6: Cabinet with Doors
// ---------------------------------------------------------------------------
function cabinetDoor(a: Assembly) {
  const { w, h, d, t } = a;
  const feetH = Math.min(0.08, h * 0.16);
  const footW = Math.min(0.044, w * 0.13, d * 0.13);
  const shell = caseBox(a, feetH, [], true);
  const feet = a.recipe.legStyle ? supportSet(a,feetH) : legs(w, d, footW * 0.85).map(({ x, z }, i) => a.shape(
    `foot-${i}`,
    `短柜脚 ${i + 1}`,
    [footW, feetH, footW],
    [x, feetH / 2, z],
    () => [
      { geometry: new THREE.CylinderGeometry(footW / 2, footW * 0.38, feetH - 0.004, 20), at: [0, 0.002, 0] },
      { geometry: new THREE.CylinderGeometry(footW * 0.38, footW * 0.38, 0.004, 20), at: [0, (0.004 - feetH) / 2, 0], surface: 'rubber' },
    ],
    {
      category: 'leg',
      iconKind: 'foot',
      explodeOffset: [Math.sign(x) * 0.09, -0.085, Math.sign(z) * 0.09],
      approachOffset: [0, -0.06, 0],
    },
    a.supportSurface,
  ));
  // Multiple interior shelves for taller cabinets
  const interiorShelfCount = count(a.blueprint.shelves, h >= 1.45 ? 3 : h >= 0.95 ? 2 : 1, 1, 4);
  const interiorShelves = Array.from({ length: interiorShelfCount }, (_, i) => {
    const sy = feetH + t + (shell.hSide * (i + 1)) / (interiorShelfCount + 1);
    return a.board(
      interiorShelfCount === 1 ? 'shelf' : `shelf-${i + 1}`,
      interiorShelfCount === 1 ? '内部分隔层板' : `内部分隔层板 ${i + 1}`,
      [shell.span - 0.002, t, d - 0.055],
      [0, sy, -0.004],
      { iconKind: 'panel-wide', ...a.frontOut(a.explodeScale * 0.72 + i * 0.035) },
      undefined,
      undefined,
      a.shelfSurface,
    );
  });
  a.stage('放置四脚和底板', '在软垫上对准柜脚，在四脚上安放底板。', '依次取下四个柜脚，和底板分开包好。', '柜脚高度一致，防止柜体晃动。', task(feet, undefined, 'click-latch'), task(shell.base, 'x'));
  a.stage('装侧板和内隔板', '让侧板的锁孔朝外，将隔板放在柜身中部。', '托住隔板退出，再沿两侧连接处拆开。', '隔板应比柜体前缘略缩进，给门板留出位置。', task(shell.sides, 'y'), task(interiorShelves));
  if (!shell.back) a.stage('合上顶板', '将顶板平放到侧板上。', '抬起顶板。', '检查左右接缝。', task(shell.top, 'x'));
  else a.stage('合上背板和顶板', '从后侧送入背板，对齐后盖上顶板。', '移开顶板，扶住背板从后侧抽出。', '接缝不齐时先调整一侧的板位。', task(shell.back, 'y', 'slide-track'), task(shell.top, 'x'));
  a.stage('扣紧柜体外框偏心轮', '将上下四枚偏心轮对准定位标记，逐个旋转至止位。', '柜门拆除并清空后，将柜身平放再回转偏心轮。', '别用螺丝强拉歪斜的缝。', task(shell.screws));
  addDoors(a, count(a.blueprint.doors, a.recipe.doorStyle === 'sliding' ? 2 : w < .56 ? 1 : 2, 0, 4),
    shell.span, shell.hSide, shell.sidePosY, d);
}

/** Build the storage bays from recipe counts. Drawer fronts occupy the bottom
 * band; cube inserts fill individual bays while hinged cabinet doors span them. */
function recipeCase(a: Assembly) {
  const { w, d, h, t, recipe: r } = a, kind = a.blueprint.archetype;
  const cube = kind === 'cube-grid-shelf', chest = kind === 'drawer-chest', tall = kind === 'tall-bookcase';
  const n = count(a.blueprint.drawers, chest ? 4 : 0, 0, 12);
  const doors = count(a.blueprint.doors, kind === 'cabinet-door' ? 2 : 0, 0, 8);
  const baseHeight = r.legStyle ? Math.min(.087, h * .12) : 0;
  const shell = caseBox(a, baseHeight, [], !r.openBack);
  const supports = r.legStyle ? supportSet(a, baseHeight) : [];
  const shellPose = h > 1.1 ? { pos: [0, d / 2, h / 2] as Vec3, rot: [-Math.PI / 2, 0, 0] as Vec3 } : uprightPose;
  a.stage('摆好底板', '在软垫上将底板与基座对齐。', '分开底板与支撑件。', '留意底板前后方向。',
    task([...supports, shell.base], 'x')).stagePose = shellPose;
  a.stage('合起侧板与顶板', '把侧板套入底板定位点，放入背部构件后盖上顶板。', '托住顶板后拆开两侧。', '先校对柜体对角线。',
    task(shell.sides, 'y'), ...(shell.back ? [task(shell.back, 'y', 'slide-track')] : []), task(shell.top, 'x')).stagePose = shellPose;
  a.stage('旋紧柜体连接件', '对准连接销，逐个转紧。', '将柜体放稳后回转释放连接件。', '确认接缝齐平。', task(shell.screws)).stagePose = shellPose;
  const cols = count(a.blueprint.cols, cube ? 2 : 1, 1, 6), gap = .003;
  const bayW = (shell.span - (cols - 1) * t) / cols;
  const xFor = (col: number) => -shell.span / 2 + bayW / 2 + col * (bayW + t);
  const low = baseHeight + t, inner = shell.hSide;
  const panels: Piece[] = [];
  for (let c = 1;c < cols;c++)panels.push(a.board('vertical-' + c, '竖隔板 ' + c, [t, inner, d - .038],
    [xFor(c) - bayW / 2 - t / 2, low + inner / 2, -.005], { iconKind: 'panel-tall', explodeOffset: [(c / cols - .5) * .12, 0, -d * .23] }));
  const drawerRows = Math.ceil(n / cols);
  const shelves = count(a.blueprint.shelves, r.rows !== undefined && !n ? r.rows - 1 : tall ? 4 : chest ? 0 : 1, 0, 10);
  const rows = cube ? count(a.blueprint.rows, 2, 1, 8) : 1;
  const band = cube ? inner / rows : n ? (!doors && !shelves ? inner : Math.min(inner * .54, drawerRows * .19)) : 0;
  const shelfDepth = Math.max(.06, d - (r.doorStyle === 'sliding' ? .085 : .042));
  const horizontal = (y: number) => panels.push(a.board('shelf-' + panels.length, '搁板 ' + (panels.length + 1), [shell.span, t, shelfDepth],
    [0, y, -.012], { iconKind: 'panel-wide', ...a.frontOut(d * .38 + .04 * (y - low) / inner) }, undefined, undefined, a.shelfSurface));
  if (cube) {
    for (let row = 1;row < rows;row++)horizontal(low + inner * row / rows);
  } else {
    if (n && band < inner) horizontal(low + band);
    for (let i = 0;i < shelves;i++)horizontal(low + band + (inner - band) * (i + 1) / (shelves + 1));
  }
  if (panels.length) a.stage('搭出横竖分格', '按层高逐一放入隔板。', '由高到低取出隔板。', '检查层板四角齐平。', task(panels, 'x'));
  if (n) {
    const drawerPieces = Array.from({ length: n }, (_, i) => {
      const row = Math.floor(i / cols), col = i % cols;
      const height = cube ? band / Math.max(1, drawerRows) : band / drawerRows;
      return drawer(a, 'drawer-' + i, '抽屉 ' + (i + 1), bayW - gap, height - gap, d - .038, [xFor(col), low + height * (row + .5), .01], Math.max(a.explodeScale, d * .60) + i * .033);
    });
    a.stage('滑入抽屉', '从下方起，将每只抽屉送进对应格位。', '托住抽屉并从轨道退出。', '左右滑道须同时接合。', task(drawerPieces, undefined, 'slide-track'));
  }
  if (r.hasApron || r.hasCableTray || r.hasMonitorRiser) tableFittings(a, h - t, h);
  if (doors && cube && (r.openBack || n || doors < cols)) {
    const first = n ? cols : 0;
    for (let i = 0;i < Math.min(doors, cols * rows - first);i++) {
      const cell = first + i;
      addDoors(a, 1, bayW, inner / rows - t, low + inner / rows * (Math.floor(cell / cols) + .5), d, xFor(cell % cols), 'bay-' + i + '-');
    }
  } else if (doors) {
    const frontLow = low + (n ? band : 0), height = inner - (n ? band : 0);
    addDoors(a, doors, shell.span, height, frontLow + height / 2, d);
  }
}

function tableEnclosure(a: Assembly, n: number, height: number) {
  const { w, d, t } = a, span = w * .78, depth = d * .75, bottom = a.h * .085;
  const shell = a.shape('storage-shell', '收纳柜框', [span + 2 * t, height, depth], [0, bottom + height / 2, 0], () => [
    ...signs.map(s => box([t, height, depth], [s * (span + t) / 2, 0, 0])),
    ...signs.map(s => box([span, t, depth], [0, s * (height - t) / 2, 0])),
    ...(a.recipe.openBack ? [] : [box([span, height - 2 * t, .006], [0, 0, -depth / 2 + .003])]),
  ], { iconKind: 'cabinet' });
  a.stage('组装柜框', '将柜框置于桌底，确认门面朝前。', '先移除门板，再卸下柜框。', '检查柜框接合面。', task(shell, 'x'));
  addDoors(a, n, span, height - 2 * t, bottom + height / 2, depth);
}

function addDoors(a: Assembly, doors: number, span: number, openingH: number, centerY: number, d: number, offsetX = 0, prefix = '') {
  const t = a.t;
  const sliding = a.recipe.doorStyle === 'sliding';
  const glazed = a.recipe.doorStyle === 'framed-glass' || ((!a.recipe.doorStyle || sliding) && a.blueprint.hasGlass);
  if (!doors) return;
  const reveal = 0.003;
  const pitch = (span - reveal) / doors;
  const overlap = sliding && doors > 1 ? Math.min(.016, pitch / 10) : 0;
  const doorW = pitch - reveal + overlap * (doors - 1) / doors;
  const handleD = Math.min(0.011, d * 0.04);
  const doorHeight = openingH - reveal * 2;
  const doorPieces = Array.from({ length: doors }, (_, i) => {
    const x = -span / 2 + reveal + doorW / 2 + (doorW + reveal - overlap) * i;
    const useBarHandle = doorHeight >= 0.52;
    return a.shape(
      prefix + `door-${i}`,
      `柜门 ${i + 1}`,
      [doorW, doorHeight, t],
      [offsetX + x, centerY, d / 2 - t / 2 - handleD - (sliding ? (i % 2) * (t + handleD + .003) : 0)],
      () => {
        const frame = Math.min(0.022, doorW * 0.13);
        const hingeX = doorW * (i % 2 ? 0.39 : -0.39);
        const style = a.recipe.handleStyle ?? (sliding ? 'cutout' : useBarHandle ? 'bar' : 'knob');
        const rim = glazed || a.recipe.doorStyle === 'louver';
        const front: MeshSpec[] = rim ? [
          ...signs.map(side => box([frame, doorHeight, t], [side * (doorW - frame) / 2, 0, 0])),
          { geometry: frontGeometry(doorW - 2 * frame, frame, t, style), at: [0, (doorHeight - frame) / 2, 0] },
          box([doorW - 2 * frame, frame, t], [0, -(doorHeight - frame) / 2, 0]),
        ] : [{ geometry: frontGeometry(doorW, doorHeight, t, style) }];
        if (glazed) front.push(box([doorW - 2 * frame, doorHeight - 2 * frame, t * .32], origin, 'glass'));
        if (a.recipe.doorStyle === 'louver') {
          const opening = doorHeight - 2 * frame, n = Math.max(3, Math.ceil(opening / .042)), pitch = opening / n;
          for (let k = 0;k < n;k++) front.push({
geometry: beveled([doorW - 2 * frame, pitch * 1.04, t * .27]).rotateX(-.32),
            at: [0, -opening / 2 + pitch * (k + .5), 0]
});
        }
        const gripX = (i % 2 ? -1 : 1) * (rim ? (doorW - frame) / 2 : doorW * .36);
        return [...front, ...handleMeshes(style, gripX, 0, t / 2, Math.min(.14, doorHeight * .22), handleD, true),
        ...(sliding ? [] : signs.map(end => box([.019, .020, .006], [hingeX, end * doorHeight * .30, -t / 2 - .003], 'steel')))];
      },
      {
        iconKind: 'cabinet', ...a.frontOut(Math.max(d * .44 + .07, a.explodeScale * 1.12) + i * .035),
        ...(sliding ? { approachOffset: [doorW * (i % 2 ? 1 : -1) * .7, 0, 0] as Vec3 } : {})
      },
      a.accent ?? a.material,
    );
  });
  if (sliding) {
    const tracks = signs.map((side, i) => a.shape(prefix + 'door-track-' + i, '推拉门导轨', [span, .009, 2 * t + .02],
      [offsetX, centerY + side * (doorHeight / 2 - .004), d / 2 - t - handleD], () =>
      [-1, 0, 1].map(k => box([span, .009, .002], [0, 0, k * (t + .009)], 'metal')),
      { iconKind: 'rail-pair', category: 'rail', explodeOffset: [0, side * .085, a.explodeScale * .70] }));
    a.stage('装好双轨推拉门', '将上下导轨对正，门板分别进入内外轨。', '托住门板，先从下轨提离。', '两扇门应能错开滑动。',
      task(tracks), ...doorPieces.map(p => task(p, undefined, 'slide-track')));
  } else a.stage('挂合门板', '逐扇对齐门板，检查留缝和开闭。', '扶住门板解除连接，按左右编号保护饰面。', '门钮朝前，多扇门从同一侧开始找齐缝隙。', ...doorPieces.map((p) => task(p, 'y', 'click-latch')));
}

// ---------------------------------------------------------------------------
// Archetype 7: Round Tray Table (GLADOM-style)
// ---------------------------------------------------------------------------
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
    return [{ geometry: base, surface: a.blueprint.hasGlass ? 'glass' : a.topSurface }, { geometry: lip, surface: a.recipe.topFinish ? a.topSurface : a.material }];
  }, { iconKind: 'round-table', explodeOffset: [0, a.explodeScale * 1.05, 0] });
  const ring = a.shape('rim-support', '圆圈承托架', [w - railR, railR * 2, d - railR], [0, frameY, 0], () => {
    const tube = new THREE.TorusGeometry(1, 0.05, 16, 72);
    tube.rotateX(-Math.PI / 2);
    tube.scale(frameRx, railR / 0.05, frameRz);
    return [{ geometry: tube }];
  }, { category: 'rail', iconKind: 'rail-pair', explodeOffset: [0, a.explodeScale * 0.65, 0] }, 'metal');
  const railT = Math.min(0.016, t);
  const rails = (['x', 'z'] as const).map((axis, i) => {
    const length = (axis === 'x' ? frameRx : frameRz) * 2 - legW;
    const size: Vec3 = axis === 'x' ? [length, railT, legW] : [legW, railT, length];
    const y = h * 0.40 + i * railT;
    const fullSize: Vec3 = axis === 'x' ? [frameRx * 2 + legW, topLeg, legW] : [legW, topLeg, frameRz * 2 + legW];
    const centerOff: Vec3 = [0, topLeg / 2 - y, 0];
    const p = a.board(
      `cross-frame-${i}`,
      i ? '纵向交叉腿架' : '横向交叉腿架',
      size,
      [0, y, 0],
      { iconKind: 'leg', category: 'leg', ...a.lateral(i ? 1 : -1) },
      undefined,
      () => signs.flatMap((s) => {
        const offset = along(axis, s * (axis === 'x' ? frameRx : frameRz));
        const height = topLeg - railT / 2 - y;
        const flex = Math.min(0.011, height * 0.14);
        const inward = (vertical: number, bend = 0) => new THREE.Vector3(
          offset[0] - (axis === 'x' ? s * bend : 0),
          vertical - y,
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
          {
            geometry: new THREE.CylinderGeometry(legW * 0.51, legW * 0.51, 0.008, 20),
            at: [offset[0], 0.004 - y, offset[2]] as Vec3,
            surface: 'rubber' as const,
          },
        ];
      }),
      a.accent ?? a.material,
      centerOff,
    );
    // Keep bore size accurate while storing visual footprint in specDetail
    p.spec.specDetail = compactCm(fullSize);
    return p;
  });
  const lock = a.screw('center-lock', rails[0], rails[1], origin, 'y', -1, '#105251', '中央锁紧螺栓');
  const lower = a.blueprint.hasLowerShelf
    ? a.shape('lower-tray', '可拆卸下层圆搁盘', [frameRx * 1.6, trayT, frameRz * 1.6], [0, rails[1].spec.assembledPos[1] + (railT + trayT) / 2, 0], () => [{
        geometry: new THREE.CylinderGeometry(1, 1, trayT, 64).scale(frameRx * 0.8, 1, frameRz * 0.8),
      }], { iconKind: 'panel-wide', explodeOffset: [0, 0.08, a.explodeScale * 0.8] }, a.shelfSurface)
    : undefined;
  a.stage('交叉安放两组腿架', '将横向和纵向腿架交叠，中段锁孔对正。', '托住两组腿架，从中段连接处平移分开。', '先检查四条腿都贴在平面。', task(rails, 'y'));
  a.stage('拧紧中心锁紧螺栓', '从交叉连接处的底面拧入螺栓。', '在软垫上放倒腿架，再从底面取出螺栓。', '锁紧时让四脚之间的夹角保持均匀。', task(lock));
  a.stage('搭上金属圆圈', '让圆圈均匀落在四个端部。', '双手平举移走金属圈。', '轻按四角确认圆圈与支点贴合。', ...(lower ? [task(lower, undefined, 'click-latch')] : []), task(ring, 'x'));
  a.stage('安放带翻边托盘', '平放托盘，使边沿均匀超出圆圈。', '从托盘两侧托起后单独包好。', '先取走托盘上的物品再移动桌子。', task(tray, 'x', 'click-latch'));
}

// ---------------------------------------------------------------------------
// Archetype 8: Utility Cart (RÅSKOG-style)
// ---------------------------------------------------------------------------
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
  const frameMidY = (baseY + topY) / 2;
  const railT = Math.min(0.016, t);
  const basketT = Math.min(0.019, t * 1.35);
  const basketRim = Math.min(0.057, h * 0.09);
  const basketW = w - 4 * tubeR - 2 * railT;
  const basketD = (tubeZ - tubeR) * 2;
  const shelves = count(a.blueprint.shelves, 3, 2, Math.min(5, Math.floor(h / 0.08)));
  const trayYs = Array.from({ length: shelves }, (_, i) =>
    baseY + (h - baseY - basketRim - tubeR * 2) * (i + 0.40) / shelves);
  const frames = signs.map((s, i) => a.shape(
    `tube-frame-${i}`,
    i ? '右 U 形管架' : '左 U 形管架',
    [tubeR * 2, topY - baseY, tubeZ * 2 + tubeR * 2],
    [s * tubeX, frameMidY, 0],
    () => {
      const p = (y: number, z: number) => new THREE.Vector3(0, y - frameMidY, z);
      const path = new THREE.CurvePath<THREE.Vector3>();
      path.add(new THREE.LineCurve3(p(baseY, -tubeZ), p(topY - bend, -tubeZ)));
      path.add(new THREE.QuadraticBezierCurve3(p(topY - bend, -tubeZ), p(topY, -tubeZ), p(topY, -tubeZ + bend)));
      path.add(new THREE.LineCurve3(p(topY, -tubeZ + bend), p(topY, tubeZ - bend)));
      path.add(new THREE.QuadraticBezierCurve3(p(topY, tubeZ - bend), p(topY, tubeZ), p(topY - bend, tubeZ)));
      path.add(new THREE.LineCurve3(p(topY - bend, tubeZ), p(baseY, tubeZ)));
      const tube = new THREE.TubeGeometry(path, 64, tubeR, 16, false);
      const caps = signs.map((end) => new THREE.CircleGeometry(tubeR, 16)
        .rotateX(Math.PI / 2).translate(0, baseY - frameMidY, end * tubeZ));
      const geometry = mergeGeometries([tube, ...caps]);
      [tube, ...caps].forEach((mesh) => mesh.dispose());
      return [{ geometry }];
    },
    { ...a.lateral(s), category: 'frame', iconKind: 'cart' },
    a.accent ?? a.material,
  ));
  const wheels = signs.flatMap((s, i) => signs.map((z, j) => {
    const wheelWidth = Math.min(tubeR * 2, 0.020);
    const x = s * (w / 2 - wheelWidth / 2);
    return a.shape(
      `wheel-${i}-${j}`,
      '底部万向滚轮',
      [wheelWidth, baseY, wheelR * 2],
      [x, wheelR, z * tubeZ],
      () => [
        { geometry: new THREE.CylinderGeometry(wheelR, wheelR, wheelWidth, 24).rotateZ(Math.PI / 2), surface: 'rubber' },
        { geometry: new THREE.CylinderGeometry(tubeR * 0.78, tubeR * 0.78, stemH, 16), surface: 'metal', at: [s * tubeX - x, wheelR + stemH / 2, 0] },
      ],
      {
        category: 'hardware',
        iconKind: 'foot',
        specDetail: `Ø ${Math.round(wheelR * 2000)} mm`,
        trayGroup: 'wheel',
        material: '金属 · 哑光轮面',
        explodeOffset: [s * 0.08, -0.09, z * 0.08],
        approachOffset: [0, -0.06, 0],
      },
    );
  }));
  const trays = trayYs.map((y, i) => a.board(
    `basket-${i}`,
    `第 ${i + 1} 层围边托盘`,
    [basketW, basketT, basketD],
    [0, y, 0],
    { iconKind: 'panel-wide', ...a.frontOut(a.explodeScale * 0.75 + i * 0.09), approachOffset: [0, 0.16 + i * 0.03, 0] },
    a.recipe.roundedTop ? roundedProfile(basketW,basketD,Math.min(basketW,basketD)*.44) : undefined,
    () => {
      const lip = Math.min(0.007, t / 2);
      const rimH = Math.min(0.008, basketRim * 0.33);
      const rimY = basketT / 2 + basketRim - rimH / 2;
      if (a.recipe.roundedTop) {
        const rim = new THREE.TorusGeometry(1,.018,9,64).rotateX(Math.PI/2).scale(basketW*.49,lip/.018,basketD*.49);
        return [{geometry:rim,at:[0,rimY,0] as Vec3,surface:a.accent??a.material},
          ...Array.from({length:20},(_,k)=>box([Math.min(.004,lip),basketRim,Math.min(.004,lip)],
            [basketW*.49*Math.cos(k*Math.PI/10),basketT/2+basketRim/2,basketD*.49*Math.sin(k*Math.PI/10)],a.accent??a.material))];
      }
      const postH = basketRim - rimH;
      const postY = basketT / 2 + postH / 2;
      const postW = Math.min(0.004, lip);
      const positions = (span: number) => {
        const n = Math.max(4, Math.ceil(span / 0.029));
        return Array.from({ length: n }, (_, k) => -span / 2 + postW / 2 + k * (span - postW) / (n - 1));
      };
      return signs.flatMap((s) => [
        box([basketW, rimH, lip], [0, rimY, s * (basketD - lip) / 2]),
        ...positions(basketW).map((x) => box([postW, postH, postW], [x, postY, s * (basketD - lip) / 2])),
        box([lip, rimH, basketD - 2 * lip], [s * (basketW - lip) / 2, rimY, 0]),
        ...positions(basketD - 2 * lip).map((z) => box([postW, postH, postW], [s * (basketW - lip) / 2, postY, z])),
      ]);
    },
    i === shelves-1 ? (a.blueprint.hasGlass ? 'glass' : a.topSurface) : a.material,
  ));
  const rails = trayYs.map((y, i) => signs.map((s, j) => a.board(
    `rail-${i}-${j}`,
    '托盘支撑条',
    [railT, basketT, basketD],
    [s * (basketW / 2 + railT / 2), y, 0],
    { ...a.lateral(s), explodeOffset: [s * a.explodeScale * .40, 0, 0], category: 'rail', iconKind: 'rail-pair' },
    undefined,
    undefined,
    'metal',
  )));
  const screws = [0, shelves - 1].flatMap((row) => rails[row].map((rail, j) =>
    a.screw(`screw-${row}-${j}`, rail, trays[row], [0, trayYs[row], 0], 'x', signs[j])));
  a.stage('摆稳两侧 U 形金属框', '让两边管框开口朝下，支撑点朝内。', '将两侧管框分开包好，避免金属之间摩擦。', '左右管架顶把手同向。', task(frames, 'y'));
  a.stage('装上底部滚轮', '分别把四枚滚轮抵到管框下端。', '将小车放倒在软垫上，托住轮座取出。', '安上后检查滚轮方向和四脚是否齐平。', task(wheels, 'x', 'click-latch'));
  a.stage('安放各层承托条', '逐层装入左右承托条，保持同层高度一致。', '托住承托条，沿管框内侧退出。', '同一高度的两条支撑先配成一对。', task(rails.flat(), 'y'));
  a.stage('放入围边托盘', '由下而上将有围边的一面朝上装进管框。', '清空托盘并从最高一层开始取出。', '托盘边缘应贴合承托条。', ...trays.map((tray) => task(tray, undefined, 'slide-track')));
  a.stage('锁紧四颗固定螺丝', '在最上层和最下层锁紧两侧螺丝。', '托住托盘，分别松开上下两层侧面的螺丝。', '接缝贴合后停手，检查滚轮顺畅。', task(screws));
}

// ---------------------------------------------------------------------------
// Archetype 9: Office Desk
// ---------------------------------------------------------------------------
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
  const desktop = a.board(
    'top',
    '长桌面',
    [w, desktopT, d],
    [0, h - desktopT / 2, 0],
    {
      iconKind: 'desk',
      explodeOffset: [0, Math.max(0.18, a.explodeScale * 0.88), 0],
      tip: '先在软垫上确认桌下孔位，留出背面走线方向。',
    },
    roundedProfile(w, d, Math.min(0.013, w / 20, d / 20)),
    // Subtle rear cable grommet ring on desktop
    () => [{
      geometry: new THREE.CylinderGeometry(0.024, 0.024, 0.002, 24),
      at: [0, desktopT / 2 + 0.0006, -d * 0.34],
      surface: 'rubber',
    }],
  );
  const capY = legH - capT / 2;
  const leftX = -w / 2 + inset + legW / 2;
  const rightX = w / 2 - inset - (drawerCount ? pedestalW : legW) / 2;
  const padH = 0.004;
  const endPosts = () => [
    ...signs.flatMap((s) => [
      box([legW, legH - capT - padH, legW], [0, (-legH + padH) / 2, s * (endDepth - legW) / 2], a.supportSurface),
      box([legW, padH, legW], [0, padH / 2 - capY, s * (endDepth - legW) / 2], 'rubber'),
    ]),
    // Lower side stretcher bar between front & rear legs
    box([legW * 0.65, legW * 0.55, endDepth - legW * 2], [0, -legH * 0.72, 0], a.supportSurface),
  ];
  const left = a.board(
    'left-frame',
    '左侧桌腿架',
    [legW, capT, endDepth],
    [leftX, capY, 0],
    { ...a.lateral(-1), iconKind: 'leg', category: 'frame' },
    undefined,
    endPosts,
    a.supportSurface,
    [0, -legH / 2 + capT / 2, 0],
  );
  const innerCabinetH = legH - capT - t;
  const drawerHeight = (innerCabinetH - (drawerCount + 1) * 0.004) / Math.max(drawerCount, 1);
  const drawerWidth = pedestalW - t * 2 - 0.003;
  const drawerLows = Array.from({ length: drawerCount }, (_, i) => t + 0.004 + (drawerHeight + 0.004) * i);
  const right = a.board(
    'right-frame',
    drawerCount ? '右侧抽屉边柜框' : '右侧桌腿架',
    [drawerCount ? pedestalW : legW, capT, endDepth],
    [rightX, capY, 0],
    { ...a.lateral(1), iconKind: drawerCount ? 'cube' : 'leg', category: 'frame' },
    undefined,
    () => {
      if (!drawerCount) return endPosts();
      return [
        box([pedestalW, t - padH, endDepth], [0, (t + padH) / 2 - capY, 0]),
        ...legs(pedestalW, endDepth, Math.min(0.020, pedestalW * 0.16)).map(({ x, z }) =>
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
    },
    a.supportSurface,
    [0, -legH / 2 + capT / 2, 0],
  );
  const x0 = leftX + legW / 2;
  const x1 = rightX - (drawerCount ? pedestalW : legW) / 2;
  const braceHeight = Math.min(0.095, h * 0.19);
  const brace = a.board(
    'rear-brace',
    '后侧加固横梁',
    [Math.max(0.08, x1 - x0), braceHeight, legW],
    [(x0 + x1) / 2, h * 0.62, -(endDepth - legW) / 2],
    {
      iconKind: 'rail-pair',
      category: 'rail',
      explodeOffset: [0, 0.055, -Math.max(0.18, a.explodeScale * 0.8)],
      approachOffset: [0, 0, -0.13],
    },
    undefined,
    // Under-desktop horizontal apron beam
    () => [box([Math.max(0.08, x1 - x0), 0.024, 0.028], [0, h - desktopT - 0.014 - h * 0.62, (endDepth - legW) / 2], a.supportSurface)],
    a.supportSurface,
  );
  const screws = [left, right].flatMap((frame, i) => signs.map((s, j) => a.screw(
    `screw-${i}-${j}`,
    frame,
    desktop,
    [frame.spec.assembledPos[0], 0, d * 0.20 * s],
    'y',
    -1,
    i === 1 && drawerCount ? '#118331' : '#105251',
  )));
  const drawers = drawerLows.map((low, i) => drawer(
    a,
    `drawer-${i}`,
    `边柜抽屉 ${i + 1}`,
    drawerWidth,
    drawerHeight,
    endDepth - t - 0.014,
    [rightX, low + drawerHeight / 2, (t + 0.014) / 2],
    a.explodeScale * 0.85 + i * 0.065,
  ));
  a.stage('立好左右桌腿架', '让左右支架的桌面接合面朝上。', '分别托住两个支架，从中央分开包好。', '带抽屉边柜的一侧先认准前后。', task(left, 'y'), task(right, 'y'));
  a.stage('接入后部横梁', '把加固横梁放在桌后连接左右支架。', '托住横梁从桌后平移退出。', '横梁应留在桌后，不占用前部坐姿空间。', task(brace, 'x'));
  a.stage('安装长桌面', '两人抬平桌面，把桌底孔分别对齐两端支架。', '松完锁紧螺栓后抬走桌面，竖放时护住边角。', '较长桌面两端同时落下。', task(desktop, 'x'));
  a.stage('拧紧四颗桌面锁紧螺栓', '从桌面下部依次起牙，两侧对称拧紧。', '托住桌面，再由下向上松开螺栓。', '检查桌面与支架的接口齐平。',
    ...(drawerCount ? [task(screws.slice(0, 2)), task(screws.slice(2))] : [task(screws)]));
  if (drawers.length) {
    a.stage('滑入边柜抽屉', '从最下格开始将抽屉顺轨道滑入。', '取空抽屉，再从上至下逐个拔出。', '两侧导轨同时接入，遇阻就退出重对。', ...drawers.map((p) => task(p, undefined, 'slide-track')));
  } else {
    const frames = a.stages.shift()!;
    a.stages.unshift(
      { ...frames, label: '摆放左侧腿架', tasks: [task(left, 'y')] },
      { ...frames, label: '对齐右侧腿架', tasks: [task(right, 'y')] },
    );
  }
}

// ---------------------------------------------------------------------------
// Archetype 10: Seating & Chairs (6 rich sub-silhouettes!)
// ---------------------------------------------------------------------------
type ChairVariant = 'swivel' | 'bar-stool' | 'bench' | 'stool' | 'lounge' | 'dining';

function classifyChairVariant(a: Assembly): ChairVariant {
  const { item, blueprint, w, d, h } = a;
  if (a.recipe.chairStyle) {
    return ({'dining-slat':'dining', 'dining-solid':'dining', 'armchair-lounge':'lounge',
      'swivel-office':'swivel', 'bar-stool':'bar-stool', 'bench-shoe':'bench'} as const)[a.recipe.chairStyle];
  }
  const text = `${item.series} ${item.cnName}`;
  if (/办公椅|转椅|会议椅|MARKUS|FLINTAN|ALEFJÄLL|JÄRVFJÄLLET|HATTEFJÄLL|GRÖNFJÄLL|SMÖRKULL|MALSKÄR|ÖRFJÄLL|FJÄLLBERGET|LÅNGFJÄLL/i.test(text)) {
    return 'swivel';
  }
  if (item.category === 'stool') {
    if (h >= 0.60 || /高脚凳|吧凳|DALFRED/i.test(text)) return 'bar-stool';
    if ((w >= 0.56 && w / d >= 1.45) || /长凳|鞋柜凳/i.test(text)) return 'bench';
    return 'stool';
  }
  if (blueprint.hasArmrests === true || /扶手椅|靠背椅|沙发/i.test(text) || (w >= 0.65 && d >= 0.65)) {
    return 'lounge';
  }
  return 'dining';
}

function swivelOfficeChair(a: Assembly) {
  const { h, w, d, t } = a;
  const chairFrame = a.material === 'linen' ? a.accent ?? 'matteCharcoal' : a.material;
  const seatW = Math.min(w * 0.74, 0.52);
  const seatD = Math.min(d * 0.74, 0.50);
  const seatY = THREE.MathUtils.clamp(h * 0.44, 0.42, 0.52);
  const seatT = 0.048;
  const hubY = 0.095;
  const starR = Math.min(w, d) * 0.46;
  const wheelR = 0.026;

  // 5-star caster base
  const starBase = a.recipe.legStyle === 'pedestal' ? supportSet(a,hubY+wheelR)[0] : a.shape('star-base', '五星脚架底座', [starR * 2, hubY + 0.02, starR * 2], [0, hubY / 2 + wheelR, 0], () => {
    const parts: MeshSpec[] = [
      { geometry: new THREE.CylinderGeometry(0.032, 0.036, 0.055, 20), surface: 'steel' },
    ];
    for (let i = 0; i < 5; i++) {
      const angle = (i * Math.PI * 2) / 5;
      const hubInset = .029;
      const spoke = beveled([0.028, 0.020, starR - hubInset], 0.004);
      spoke.rotateY(angle);
      spoke.translate(Math.sin(angle) * ((starR + hubInset) / 2), -0.005, Math.cos(angle) * ((starR + hubInset) / 2));
      parts.push({ geometry: spoke, surface: 'steel' });
      const wx = Math.sin(angle) * (starR - 0.015);
      const wz = Math.cos(angle) * (starR - 0.015);
      const wheel = new THREE.CylinderGeometry(wheelR, wheelR, 0.028, 18).rotateZ(Math.PI / 2).rotateY(-angle);
      parts.push({ geometry: wheel, at: [wx, -hubY / 2, wz], surface: 'rubber' });
    }
    return parts;
  }, { category: 'frame', iconKind: 'foot', explodeOffset: [0, -a.explodeScale * 0.8, 0] }, 'steel');

  // Gas lift cylinder
  const plateT = Math.max(t, .014);
  const liftBottom = a.recipe.legStyle === 'pedestal' ? hubY + wheelR : hubY / 2 + wheelR + .0275;
  const liftH = seatY - seatT - plateT - .036 - liftBottom;
  const gasLift = a.shape('gas-lift', '气压升降柱', [0.052, liftH, 0.052], [0, liftBottom + liftH / 2, 0], () => [
    { geometry: new THREE.CylinderGeometry(0.026, 0.028, liftH * 0.62, 20), at: [0, -liftH * 0.19, 0], surface: 'matteCharcoal' },
    { geometry: new THREE.CylinderGeometry(0.016, 0.016, liftH * 0.50, 20), at: [0, liftH * 0.25, 0], surface: 'metal' },
  ], { category: 'leg', iconKind: 'leg', explodeOffset: [0, a.explodeScale * 0.12, 0], approachOffset: [0, 0.12, 0] }, 'matteCharcoal');

  const seat = a.board('seat', '圆角椅座', [seatW, seatT, seatD], [0, seatY - seatT / 2, 0], {
    iconKind: 'chair', explodeOffset: [0, a.explodeScale * 0.35, 0],
  }, roundedProfile(seatW, seatD, 0.036), undefined, chairFrame);

  // Backrest (tall with headrest if h >= 1.1)
  const backH = Math.max(0.32, h - seatY);
  const backT = 0.032;
  const backZ = -seatD * 0.46;
  const backrest = a.shape('backrest', '向后倾斜的靠背', [seatW * 0.88, backH, backT], [0, seatY + backH / 2, backZ], () => {
    const meshes: MeshSpec[] = [
      { geometry: beveled([seatW * 0.86, backH * (a.recipe.openBack ? .68 : .86), backT], 0.016), at: [0, backH * (a.recipe.openBack ? .06 : -.03), 0], surface:a.recipe.topFinish ? a.topSurface : chairFrame },
      // Spine bar connecting backrest to seat mechanism
      box([0.055, backH * 0.45, 0.022], [0, -backH * 0.38, backT * 0.65], 'steel'),
    ];
    if (h >= 1.1) {
      meshes.push({ geometry: beveled([seatW * 0.56, 0.13, backT * 1.15], 0.014), at: [0, backH * 0.44, 0.012] });
    }
    return meshes;
  }, { iconKind: 'back-panel', explodeOffset: [0, a.explodeScale * 0.65, -a.explodeScale * 0.85], approachOffset: [0, 0.10, -0.10] }, chairFrame);

  // Armrests
  const armH = Math.min(0.24, backH * 0.42);
  const armW = 0.042;
  const armD = seatD * 0.58;
  const arms = signs.map((s, i) => a.shape(`arm-${i}`, i ? '右扶手' : '左扶手', [armW, armH, armD], [s * (seatW / 2 + armW * 0.35), seatY + armH / 2, 0.02], () => [
    { geometry: beveled([armW, 0.024, armD], 0.008), at: [0, armH / 2 - 0.012, 0], surface: 'matteCharcoal' },
    box([0.022, armH - 0.024, 0.032], [-s * 0.008, -0.012, -armD * 0.12], 'steel'),
  ], { ...a.lateral(s), iconKind: 'leg' }, 'matteCharcoal'));

  // Under-seat lock bolts
  const boltBlock = a.board('mech-plate', '座下连接板', [seatW * 0.32, plateT, seatD * 0.34], [0, seatY - seatT - plateT / 2, 0], {
    category: 'rail', iconKind: 'panel', explodeOffset: [0, -0.09, 0],
  }, undefined, () => [
    box([seatW * .14, .036, seatD * .16], [0, -plateT / 2 - .018, 0], 'matteCharcoal'),
    { geometry: new THREE.CylinderGeometry(.005, .005, seatW * .36, 12).rotateZ(Math.PI / 2),
      at: [seatW * .24, -plateT / 2 - .018, .02], surface: 'metal' },
  ], 'steel');
  const locks = signs.flatMap((sx, i) => signs.map((sz, j) =>
    a.screw(`seat-screw-${i}-${j}`, boltBlock, seat, [sx * seatW * 0.11, 0, sz * seatD * 0.11], 'y', -1)));

  if (a.recipe.legStyle==='pedestal') a.stage('放平中央柱座','将圆盘底座放在平整地面。','托住边缘，单独收起底座。','盘底与地面应贴合。',task(starBase,'y'));
  else a.stage('摆稳五星脚架底座', '将五星滚轮底座平放在地面，确认五枚万向轮落地平稳。', '抬起座椅后将五星底座单独收纳。', '安装前可先轻推测试滚轮是否顺滑。', task(starBase, 'y', 'click-latch'));
  a.stage('插入气压升降柱', '将气压柱粗端垂直插入五星底座中心锥孔。', '扶稳底座，沿轴线垂直分离气压柱。', '气压柱靠锥度自锁，无需额外涂抹润滑油。', task(gasLift, undefined, 'click-latch'));
  const inverted = { pos: [0, seatY, 0] as Vec3, rot: [Math.PI, 0, 0] as Vec3 };
  const prep = a.stage('认准圆角椅座底面', '将座面倒扣在软垫上，把座下连接板对准椅座底面四个螺孔。', '将椅座翻面保护饰面后拆下连接板。', '调节拉杆应位于坐姿右侧。', task([seat, boltBlock], 'x'));
  prep.stagePose = inverted;
  prep.partOverrides = {};
  prep.isolateParts = true;
  const tighten = a.stage('锁紧座面下四颗螺丝', '从下方沿孔轴旋入四颗螺丝，逐颗交替收紧。', '将椅面倒扣并软垫保护，从下方逐颗退钉。', '收紧后将椅座套入气压柱顶端。', task(locks));
  tighten.stagePose = inverted;
  tighten.partOverrides = Object.fromEntries([seat, boltBlock].map(({ spec }) =>
    [spec.id, { pos: spec.assembledPos, rot: spec.assembledRot }]));
  tighten.isolateParts = true;
  a.stage('安装上部组件', '依次对正安装靠背与左右扶手。', '先卸下左右扶手，再托住靠背拆离。', '靠背与扶手需左右对称收紧。', task(backrest, 'y'), task(arms, 'y'));
}

function seatingChair(a: Assembly) {
  const variant = classifyChairVariant(a);
  if (variant === 'swivel') {
    swivelOfficeChair(a);
    return;
  }

  const { h, w, d, t } = a;
  const isStool = variant === 'stool' || variant === 'bar-stool' || variant === 'bench';
  const backrest = !isStool && (a.recipe.chairStyle !== undefined || (a.blueprint.hasBackrest ?? true));
  const armrests = variant === 'lounge' ? true : (isStool ? false : a.blueprint.hasArmrests === true);
  const chairFrame = a.material === 'linen' ? a.accent ?? 'birch' : a.material;
  const seatT = Math.min(0.032, h * 0.125);
  const padded = variant === 'lounge' || a.blueprint.accentFinish === 'linen' || a.blueprint.finish === 'linen' ||
    /软包|软垫|布艺|亚麻|织物/.test(a.item.cnName + a.item.material);
  const padH = variant === 'lounge' ? Math.min(0.068, h * 0.12) : Math.min(0.032, h * 0.10);
  const seatY = backrest ? h * 0.50 : h - (padded ? padH : 0);
  const seatBase = seatY - seatT;
  const plateT = Math.max(t, 0.013);
  const legH = Math.max(0.08, seatBase - plateT);
  const legW = Math.min(0.036, w * 0.13, d * 0.13);
  const extension = Math.min(0.026, w * 0.095);
  const inset = legW * 0.70 + 0.013;
  const isRoundSeat = a.recipe.roundedTop ?? ((variant === 'stool' || variant === 'bar-stool') && Math.abs(w - d) < 0.08 && !/长凳|方/i.test(a.item.cnName));
  const seatProfile=roundedProfile(w,d,isRoundSeat ? Math.min(w,d)*.44 : Math.min(.024,w/11,d/11));
  if (a.recipe.handleStyle==='cutout') {
    seatProfile.throughSlot=createRoundedRectShape(w*.22,d*.065,.008).getPoints(12).slice(0,-1).map(p=>[p.x,p.y]);
  }
  const isThreeLeg = variant === 'stool' && /三脚|KYRRE/i.test(a.item.series + a.item.cnName);

  const seat = a.board('seat','圆角椅座',[w,seatT,d],[0,seatY-seatT/2,0],{
    iconKind:isRoundSeat?'stool':variant==='lounge'?'armchair':'chair',explodeOffset:[0,a.explodeScale*.75,0],
  },seatProfile,undefined,!padded?a.accent??chairFrame:chairFrame);

  const legCoords = isThreeLeg
    ? [0, 1, 2].map((k) => {
        const ang = (k * Math.PI * 2) / 3 - Math.PI / 2;
        const r = Math.min(w, d) * 0.34;
        return { x: Math.cos(ang) * r, z: Math.sin(ang) * r };
      })
    : legs(w, d, inset);

  const recipeSupports = a.recipe.legStyle ? supportSet(a,seatBase) : undefined;
  const mounts = recipeSupports ? [] : legCoords.map(({ x, z }, i) => {
    const sx = Math.sign(x) || 1;
    const sz = Math.sign(z) || 1;
    const capX = x - sx * extension / 2;
    const splayX = variant === 'bar-stool' ? 0.022 : 0.014;
    const splayZ = variant === 'bar-stool' ? 0.022 : 0.012;
    const cap = a.board(
      `leg-${i}`,
      `微外八椅腿 ${i + 1}`,
      [legW + extension, plateT, legW],
      [capX, seatBase - plateT / 2, z],
      {
        category: 'leg',
        iconKind: 'leg',
        explodeOffset: [sx * a.explodeScale * 0.65, -0.05, sz * a.explodeScale * 0.65],
        approachOffset: [0, -0.095, 0],
      },
      undefined,
      () => {
        const leg = beveled([legW, legH, legW], 0.005);
        const position = leg.attributes.position;
        for (let p = 0; p < position.count; p++) {
          const slope = THREE.MathUtils.clamp((legH / 2 - position.getY(p)) / legH, 0, 1);
          position.setX(p, position.getX(p) + sx * splayX * slope);
          position.setZ(p, position.getZ(p) + sz * splayZ * slope);
        }
        leg.computeVertexNormals();
        return [{ geometry: leg, at: [x - capX, -(legH + plateT) / 2, 0] }];
      },
      chairFrame,
      [0, -legH / 2, 0],
    );
    return { cap, anchor: [x - sx * (legW + extension) / 2, 0, z] as Vec3 };
  });
  const locks = mounts.map(({ cap, anchor }, i) => a.screw(`seat-screw-${i}`, cap, seat, anchor, 'y', -1));

  const upper: Piece[] = [];
  const cushions: Piece[] = [];
  const backT = Math.min(0.018, d * 0.11);
  const lean = variant === 'lounge' ? Math.min(0.11, d * 0.16) : Math.min(0.075, d * 0.18);
  const lowZ = -d / 2 + lean + backT * 0.75;
  const highZ = lowZ - lean;

  // Bar stool circular footrest ring
  if (variant === 'bar-stool') {
    const ringR = Math.min(w, d) * 0.36;
    const ringY = h * 0.30;
    upper.push(a.shape('footrest-ring', '脚踏支撑环', [ringR * 2, 0.018, ringR * 2], [0, ringY, 0], () => {
      const torus = new THREE.TorusGeometry(ringR, 0.0085, 14, 48).rotateX(Math.PI / 2);
      return [{ geometry: torus, surface: 'metal' }];
    }, { category: 'rail', iconKind: 'rail-pair', explodeOffset: [0, -a.explodeScale * 0.45, 0] }, 'metal'));
  }

  // Bench slatted lower shoe rack
  if (variant === 'bench' && a.blueprint.hasLowerShelf !== false) {
    const rackW = w - inset * 2.2;
    const rackD = d - inset * 1.5;
    const rackY = h * 0.30;
    const slatCount = Math.max(3, Math.floor(rackD / 0.065));
    upper.push(a.shape('lower-shelf', '下层储物板', [rackW, t, rackD], [0, rackY, 0], () => {
      const slatD = Math.min(0.036, (rackD / slatCount) * 0.65);
      return Array.from({ length: slatCount }, (_, idx) => {
        const sz = -rackD / 2 + slatD / 2 + (idx * (rackD - slatD)) / Math.max(1, slatCount - 1);
        return box([rackW, t * 0.85, slatD], [0, 0, sz]);
      });
    }, { iconKind: 'panel-wide', ...a.frontOut(a.explodeScale * 0.8) }, a.supportSurface));
  }

  const armW = variant === 'lounge' ? Math.min(.048, w * .095) : Math.min(.028, w * .10);
  if (padded) {
    const rear = backrest ? lowZ + backT / 2 + 0.006 : -d * 0.37;
    const front = d * 0.42;
    const padWidth = Math.min(w * 0.86, w - (armrests ? 2 * (armW + .004) : 0));
    cushions.push(a.shape('seat-cushion', '圆角亚麻坐垫', [padWidth, padH, front - rear], [0, seatY + padH / 2, (front + rear) / 2], () => [{
      geometry: beveled([padWidth, padH, front - rear], Math.min(0.024, padH * 0.4)),
    }], { iconKind: 'chair', explodeOffset: [0, a.explodeScale * 0.95, 0] }, a.recipe.topFinish ? a.topSurface : 'linen'));
  }

  if (backrest) {
    const exposed = h - seatY;
    const midZ = (lowZ + highZ) / 2;
    const back = a.shape('backrest', '向后倾斜的靠背', [w * 0.86, exposed, backT], [0, seatY + exposed / 2, midZ], () => {
      const meshes: MeshSpec[] = [];
      const supportH = exposed * (a.recipe.chairStyle === 'dining-slat' ? .79 : a.recipe.chairStyle === 'dining-solid' ? .16 : .44);
      const topH = exposed - supportH;
      const topShape = beveled([w * 0.86, topH, backT], 0.009);
      topShape.translate(0, (supportH + exposed) / 2 - exposed / 2, lowZ - midZ);
      meshes.push({ geometry: topShape });
      // Dining chair gets 3–4 vertical slats; lounge gets two solid uprights
      const slatOffsets = variant === 'dining' && a.recipe.chairStyle !== 'dining-solid' ? [-0.32, -0.11, 0.11, 0.32] : [-0.28, 0.28];
      for (const frac of slatOffsets) {
        const slat = beveled([Math.max(t, 0.018), supportH, backT], 0.004);
        slat.translate(frac * w, supportH / 2 - exposed / 2, lowZ - midZ);
        meshes.push({ geometry: slat });
      }
      for (const mesh of meshes) {
        const pos = mesh.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const yNorm = THREE.MathUtils.clamp((pos.getY(i) + exposed / 2) / exposed, 0, 1);
          pos.setZ(i, pos.getZ(i) + (highZ - lowZ) * yNorm);
        }
        mesh.geometry.computeVertexNormals();
      }
      return meshes;
    }, { iconKind: 'back-panel', explodeOffset: [0, a.explodeScale * 0.65, -a.explodeScale * 0.85], approachOffset: [0, 0.10, 0] }, !padded ? a.accent ?? chairFrame : chairFrame);
    upper.push(back);

    if (padded) {
      const padHeight = exposed * (variant === 'lounge' ? 0.62 : 0.45);
      const y = exposed * (variant === 'lounge' ? 0.62 : 0.73);
      const z = lowZ + (highZ - lowZ) * y / exposed + (backT + padH) / 2;
      cushions.push(a.shape('back-cushion', '亚麻靠背软垫', [w * 0.76, padHeight, padH], [0, seatY + y, z], () => {
        const geometry = beveled([w * 0.76, padHeight, padH], 0.016);
        const positions = geometry.attributes.position;
        for (let i = 0; i < positions.count; i++) {
          positions.setZ(i, positions.getZ(i) + (highZ - lowZ) * positions.getY(i) / exposed);
        }
        geometry.computeVertexNormals();
        return [{ geometry }];
      }, { iconKind: 'chair', explodeOffset: [0, a.explodeScale * 0.55, a.explodeScale * 0.45] }, a.recipe.topFinish ? a.topSurface : 'linen'));
    }
  }

  if (armrests) {
    const armTop = backrest ? h * 0.76 : h;
    const armH = Math.max(0.12, armTop - seatY);
    const armT = Math.min(t * 1.4, armH / 4);
    const armD = d * 0.66;
    const armZ = d * 0.06;
    upper.push(...signs.map((s, i) => a.shape(
      `arm-${i}`,
      i ? '右扶手' : '左扶手',
      [armW, armH, armD],
      [s * (w / 2 - armW / 2), seatY + armH / 2, armZ],
      () => [
        { geometry: beveled([armW, armT, armD], 0.010), at: [0, armH / 2 - armT / 2, 0] },
        ...signs.map((end) => box([armW * 0.85, armH - armT, armW * 0.85], [0, -armT / 2, end * armD * 0.36])),
      ],
      { ...a.lateral(s), iconKind: 'leg' },
      chairFrame,
    )));
  }

  const invertedSeat = { pos: [0, seatY, 0] as Vec3, rot: [Math.PI, 0, 0] as Vec3 };
  a.stage('认准圆角椅座底面', '把椅座放在软垫上，找到支架锁孔。', '将椅座正面朝上包好，再搬运。', '安装前区分座面前后。', task(seat, 'x')).stagePose = invertedSeat;
  const frontCount = Math.ceil(mounts.length / 2);
  if (recipeSupports) {
    a.stage('安装座面支架','将支架放在椅座底面的连接位。','托住支架并分离。','翻正后检查各支点。',task(recipeSupports,'y')).stagePose=invertedSeat;
    const fasteners = mountingScrews(a,recipeSupports,'seat-screw');
    a.stage('锁紧座面支架','将螺栓穿过安装面，交替拧紧。','托住支架退出螺栓。','先找正接头，再收紧。',task(fasteners)).stagePose=invertedSeat;
  } else {
  a.stage('安装两条前腿', '把前腿接合片指向椅座下部，椅脚微向外张开。', '托住前腿并分开接合片。', '椅腿前后位置相同，倾角应左右对称。', task(mounts.slice(0, frontCount).map(({ cap }) => cap), 'z')).stagePose = invertedSeat;
  a.stage('对齐两条后腿', '把后腿接合片放到剩余孔位，与前腿保持同一高度。', '从下方扶住后腿再移开。', '锁螺丝前检查底面各脚共面。', task(mounts.slice(frontCount).map(({ cap }) => cap), 'x')).stagePose = invertedSeat;
  a.stage('锁紧座面下四颗螺丝', '从下方沿孔轴旋入螺丝，逐颗交替收紧。', '将椅面倒扣并软垫保护，从下方逐颗退钉。', '收紧后翻正并逐角轻压检查椅腿。', task(locks)).stagePose = invertedSeat;
  }
  if (a.recipe.hasApron) tableFittings(a,seatBase,seatY);
  if (upper.length || cushions.length) {
    a.stage(
      '安装上部组件',
      '翻正椅架后，依次装好上部构件、支撑环与软垫。',
      '先松开软垫扣合点，再托住上部构件逐件取下。',
      '靠背向后微倾，扶手须左右同高。',
      ...upper.map((p) => task(p, 'y')),
      ...cushions.map((p) => task(p, undefined, 'click-latch')),
    ).stagePose = uprightPose;
  }
}

const builders: Record<FurnitureArchetype, (assembly: Assembly) => void> = {
  'step-stool': stepStool,
  'four-leg-table': fourLegTable,
  'round-tray-table': roundTrayTable,
  'cube-grid-shelf': cubeGrid,
  'tall-bookcase': tallBookcase,
  'drawer-chest': drawerChest,
  'cabinet-door': cabinetDoor,
  'utility-cart': utilityCart,
  'office-desk': officeDesk,
  'seating-chair': seatingChair,
};

// ---------------------------------------------------------------------------
// Camera Framing, Knolling Flat-Lay & PrepGuide Synthesis
// ---------------------------------------------------------------------------
function poseMatrix(pose: PartPose): THREE.Matrix4 {
  return new THREE.Matrix4()
    .makeRotationFromEuler(new THREE.Euler(...pose.rot))
    .setPosition(...pose.pos);
}

function framePieces(
  pieces: Piece[],
  placement: (p: Piece) => PartPose,
  stage: PartPose,
  direction: Vec3,
  margin = 0.80,
) {
  const vertices: THREE.Vector3[] = [];
  const stageMat = poseMatrix(stage);
  for (const p of pieces) {
    const [sx, sy, sz] = p.size;
    const [cx, cy, cz] = p.centerOffset ?? origin;
    const m = stageMat.clone().multiply(poseMatrix(placement(p)));
    for (const x of signs) for (const y of signs) for (const z of signs) {
      vertices.push(new THREE.Vector3(cx + x * sx / 2, cy + y * sy / 2, cz + z * sz / 2).applyMatrix4(m));
    }
  }
  if (!vertices.length) return { pos: [1.2, 1.0, 1.6] as Vec3, target: [0, 0.3, 0] as Vec3 };
  const center = new THREE.Box3().setFromPoints(vertices).getCenter(new THREE.Vector3());
  const forward = new THREE.Vector3(...direction).normalize();
  const right = new THREE.Vector3(0, 1, 0).cross(forward).normalize();
  const up = forward.clone().cross(right);
  const aperture = Math.tan(THREE.MathUtils.degToRad(35 / 2)) * margin;
  let distance = 0;
  for (const v of vertices) {
    v.sub(center);
    distance = Math.max(distance, v.dot(forward) + Math.max(Math.abs(v.dot(up)), Math.abs(v.dot(right)) / 0.74) / aperture);
  }
  const pos = forward.multiplyScalar(Math.max(distance, 0.35)).add(center).toArray() as Vec3;
  return { pos, target: center.toArray() as Vec3 };
}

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

function groupKeyFor(spec: PartSpec): string {
  if (spec.category === 'hardware') return `hw:${spec.ikeaCode ?? spec.name}`;
  const stripped = spec.name
    .replace(/^第\s*\d+\s*层/, '')
    .replace(/\s*\d+$/, '')
    .replace(/^[左右]/, '')
    .trim();
  return `part:${stripped || spec.name}`;
}

function buildToolsForArchetype(archetype: FurnitureArchetype, parts: PartSpec[]): PrepToolSpec[] {
  const hasCam = parts.some((p) => p.ikeaCode === '#118331');
  const hasDowel = parts.some((p) => p.ikeaCode === '#101350');
  const hasHexScrew = parts.some((p) => p.screwAxis && p.ikeaCode !== '#118331' && p.ikeaCode !== '#104321');
  const tools: PrepToolSpec[] = [];

  if (hasCam) {
    tools.push({
      id: 'phillips',
      name: '十字螺丝刀',
      iconKind: 'screwdriver',
      required: true,
      workaround: '普通家用 PH2 十字螺丝刀即可，拧偏心轮时不要用电动起子高速硬拧。',
    });
  }
  if (hasHexScrew) {
    tools.push({
      id: 'allen-key',
      name: '内六角扳手（盒内附赠）',
      iconKind: 'allen-key',
      required: true,
      workaround: '包装五金袋内已附赠 L 型内六角扳手，也可以用 4 mm 棘轮批头加快拧紧。',
    });
  }
  if (hasDowel) {
    tools.push({
      id: 'mallet',
      name: '橡胶槌或小铁锤',
      iconKind: 'hammer',
      required: false,
      workaround: '没有橡胶槌时，可垫一本厚杂志或折好的纸板轻敲木销，避免压伤饰面。',
    });
  }
  if (archetype === 'four-leg-table' && tools.length === 0) {
    tools.push({
      id: 'hand-tighten',
      name: '徒手旋紧即可',
      iconKind: 'allen-key',
      required: false,
      workaround: '双头螺杆与桌腿均为旋入式结构，无需额外电动工具，戴防滑手套更省力。',
    });
  }
  tools.push({
    id: 'cardboard',
    name: '铺地纸箱/软垫',
    iconKind: 'panel-wide',
    required: false,
    workaround: '直接将拆开的宜家外包装瓦楞纸箱摊平铺在地上，既护地板又护板面。',
  });
  return tools;
}

function computeKnollingAndPrepGuide(
  a: Assembly,
  steps: StepSpec[],
): { prepGuide: PrepGuide; checklist: UnpackChecklistItem[] } {
  const pieces = a.pieces;
  // 1. Group structural parts in step appearance order and assign letter codes A, B, C...
  const structuralGroups = new Map<string, Piece[]>();
  const hardwareGroups = new Map<string, Piece[]>();
  const orderedPieces = [...pieces].sort((p1, p2) => p1.spec.stepIndex - p2.spec.stepIndex);
  for (const piece of orderedPieces) {
    const key = groupKeyFor(piece.spec);
    const map = piece.spec.category === 'hardware' ? hardwareGroups : structuralGroups;
    const list = map.get(key) ?? [];
    list.push(piece);
    map.set(key, list);
  }

  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const checklist: UnpackChecklistItem[] = [];
  let letterIdx = 0;
  for (const [key, group] of structuralGroups.entries()) {
    const code = letters[letterIdx % letters.length] + (letterIdx >= 26 ? String(Math.floor(letterIdx / 26)) : '');
    letterIdx++;
    for (const p of group) p.spec.partCode = code;
    const first = group[0].spec;
    checklist.push({
      id: key,
      code,
      name: first.name.replace(/\s*\d+$/, ''),
      spec: first.specDetail ?? first.dimensions,
      qty: group.length,
      iconKind: first.iconKind ?? 'panel',
      partIds: group.map((p) => p.spec.id),
      isHardware: false,
    });
  }
  for (const [key, group] of hardwareGroups.entries()) {
    const first = group[0].spec;
    checklist.push({
      id: key,
      code: first.ikeaCode,
      name: first.name,
      spec: first.specDetail ?? first.dimensions,
      qty: group.length,
      iconKind: first.iconKind ?? 'screw',
      partIds: group.map((p) => p.spec.id),
      isHardware: true,
    });
  }

  // 2. Compute non-overlapping Knolling flat-lay unpackPos / unpackRot for every piece
  type LaidItem = { piece: Piece; footW: number; footD: number; flatH: number; rot: Vec3; rotCenter: THREE.Vector3 };
  const laidStructural: LaidItem[] = [];
  for (const group of structuralGroups.values()) {
    for (const piece of group) {
      const bounds = piece.getLayoutBounds?.() ?? centeredBounds(piece.size, piece.centerOffset);
      const { x: sx, y: sy, z: sz } = bounds.getSize(new THREE.Vector3());
      let rot: Vec3;
      let footW: number;
      let footD: number;
      let flatH: number;
      if (sy <= sx && sy <= sz) {
        rot = [0, 0, 0];
        footW = sx;
        footD = sz;
        flatH = sy;
      } else if (sx <= sy && sx <= sz) {
        rot = [0, 0, Math.PI / 2];
        footW = sy;
        footD = sz;
        flatH = sx;
      } else {
        rot = [-Math.PI / 2, 0, 0];
        footW = sx;
        footD = sy;
        flatH = sz;
      }
      const cOff = bounds.getCenter(new THREE.Vector3()).applyEuler(new THREE.Euler(...rot));
      laidStructural.push({ piece, footW, footD, flatH, rot, rotCenter: cOff });
    }
  }

  const totalArea = laidStructural.reduce((sum, item) => sum + (item.footW + 0.06) * (item.footD + 0.06), 0);
  const maxPieceW = laidStructural.reduce((m, item) => Math.max(m, item.footW), 0.3);
  const targetRowW = Math.max(maxPieceW, Math.sqrt(totalArea) * 1.48, 0.95);
  const gap = THREE.MathUtils.clamp(targetRowW * 0.042, 0.055, 0.11);

  type Row = { items: LaidItem[]; width: number; depth: number };
  const rows: Row[] = [];
  let currentRow: Row = { items: [], width: 0, depth: 0 };
  for (const item of laidStructural) {
    const addW = (currentRow.items.length ? gap : 0) + item.footW;
    if (currentRow.items.length > 0 && currentRow.width + addW > targetRowW) {
      rows.push(currentRow);
      currentRow = { items: [item], width: item.footW, depth: item.footD };
    } else {
      currentRow.items.push(item);
      currentRow.width += addW;
      currentRow.depth = Math.max(currentRow.depth, item.footD);
    }
  }
  if (currentRow.items.length) rows.push(currentRow);

  const totalStructDepth = rows.reduce((sum, r) => sum + r.depth, 0) + Math.max(0, rows.length - 1) * gap;
  let cursorZ = -totalStructDepth / 2;
  for (const row of rows) {
    let cursorX = -row.width / 2;
    const rowCenterZ = cursorZ + row.depth / 2;
    for (const item of row.items) {
      const cx = cursorX + item.footW / 2;
      const cy = item.flatH / 2;
      const cz = rowCenterZ;
      item.piece.spec.unpackPos = [cx - item.rotCenter.x, cy - item.rotCenter.y, cz - item.rotCenter.z];
      item.piece.spec.unpackRot = item.rot;
      cursorX += item.footW + gap;
    }
    cursorZ += row.depth + gap;
  }

  // 3. Hardware lanes neatly laid along front edge
  const hwGroupsList = [...hardwareGroups.values()];
  if (hwGroupsList.length) {
    const lanes = hwGroupsList.map(group => {
      const items = group.map(piece => {
        const { iconKind } = piece.spec;
        // A connector's origin is at its head; a dowel or hanger bolt is centered.
        const center: Vec3 = iconKind === 'screw' || iconKind === 'cam-lock' ? [0, piece.size[1] / 2, 0] : origin;
        const bounds = piece.getLayoutBounds?.() ?? centeredBounds(piece.size, center);
        const rot: Vec3 = iconKind === 'foot' ? origin : [Math.PI / 2, 0, 0];
        bounds.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot)));
        return { piece, bounds, rot };
      });
      const cols = Math.min(4, items.length);
      const cellW = Math.max(.036, ...items.map(({ bounds }) => bounds.max.x - bounds.min.x + .012));
      const cellD = Math.max(.036, ...items.map(({ bounds }) => bounds.max.z - bounds.min.z + .014));
      return { items, cols, cellW, cellD, width: cols * cellW };
    });
    const laneGap = .11;
    let laneX = -(lanes.reduce((sum, lane) => sum + lane.width, 0) + (lanes.length - 1) * laneGap) / 2;
    const baseZ = totalStructDepth / 2 + Math.max(.14, gap * 1.6);
    for (const { items, cols, cellW, cellD, width } of lanes) {
      items.forEach(({ piece, bounds, rot }, index) => {
        const center = bounds.getCenter(new THREE.Vector3());
        piece.spec.unpackPos = [
          laneX + (index % cols + .5) * cellW - center.x, -bounds.min.y,
          baseZ + (Math.floor(index / cols) + .5) * cellD - center.z,
        ];
        piece.spec.unpackRot = rot;
      });
      laneX += width + laneGap;
    }
  }

  // 4. Frame Knolling camera & build callouts
  const unpackView = framePieces(
    pieces,
    (p) => ({ pos: p.spec.unpackPos ?? p.spec.assembledPos, rot: p.spec.unpackRot ?? origin }),
    uprightPose,
    [0.08, 2.55, 1.05],
    0.80,
  );
  const unpackCallouts: StageCallout[] = [];
  for (const group of structuralGroups.values()) {
    const first = group[0];
    const code = first.spec.partCode!;
    const pos = [...(first.spec.unpackPos ?? origin)] as Vec3;
    pos[1] += 0.045;
    unpackCallouts.push({
      id: code,
      text: group.length > 1 ? `${code} ${group.length}×` : code,
      pos,
      partIds: group.map((p) => p.spec.id),
    });
  }

  const maxSpan = Math.max(a.w, a.h, a.d);
  const isTall = a.h >= 1.2 && ['tall-bookcase', 'cabinet-door', 'drawer-chest', 'cube-grid-shelf'].includes(a.blueprint.archetype);
  const floorSpace = maxSpan >= 1.45 ? '3 × 2 米空地' : maxSpan >= 0.85 ? '2 × 1.5 米空地' : '1.5 × 1.5 米空地';
  const people = a.h >= 1.4 || a.w >= 1.3 ? '1–2 人（立起或抬面板时建议两人）' : '1 人';

  const prepGuide: PrepGuide = {
    floorSpace,
    people,
    tools: buildToolsForArchetype(a.blueprint.archetype, pieces.map((p) => p.spec)),
    checklist,
    unpackCameraPos: unpackView.pos,
    unpackCameraTarget: unpackView.target,
    unpackCallouts,
    ...(isTall ? { notInBoxNote: '不含上墙用膨胀栓与墙钉，请按家中墙体（砖墙/石膏板/混凝土）另行选配。' } : {}),
  };

  // 5. Enrich StepSpecs with needItems, callouts, hardwareBadge, loupe, caution, estimatedMinutesLeft, and stage-framed cameras
  const checklistByPartId = new Map<string, UnpackChecklistItem>();
  for (const row of checklist) {
    for (const id of row.partIds) checklistByPartId.set(id, row);
  }
  const pieceById = new Map(pieces.map((p) => [p.spec.id, p]));
  const totalSteps = Math.max(1, steps.length);

  steps.forEach((step, idx) => {
    const stepPieces = step.partIds.map((id) => pieceById.get(id)).filter((p): p is Piece => Boolean(p));
    // needItems grouped by checklist row
    const seenRows = new Map<string, { row: UnpackChecklistItem; ids: string[] }>();
    for (const piece of stepPieces) {
      const row = checklistByPartId.get(piece.spec.id);
      if (!row) continue;
      const entry = seenRows.get(row.id) ?? { row, ids: [] };
      entry.ids.push(piece.spec.id);
      seenRows.set(row.id, entry);
    }
    const needItems: StepNeedItem[] = [...seenRows.values()].map(({ row, ids }) => ({
      iconKind: row.iconKind,
      code: row.code,
      name: row.name,
      spec: row.spec,
      qty: String(ids.length),
      highlightPartIds: ids,
    }));
    step.needItems = needItems;

    // hardwareBadge & loupe
    const hwPieces = stepPieces.filter((p) => p.spec.category === 'hardware');
    if (hwPieces.length) {
      const firstHw = hwPieces[0].spec;
      step.hardwareBadge = { iconKind: firstHw.iconKind ?? 'screw', count: hwPieces.length };
      let loupeKind: LoupeKind | null = null;
      let caption = '';
      if (firstHw.ikeaCode === '#101350') {
        loupeKind = 'dowel-tap';
        caption = '沿孔轴轻敲入木销，留出一半定位';
      } else if (firstHw.ikeaCode === '#118331') {
        loupeKind = 'cam-lock';
        caption = '箭头朝向连接销，顺时针旋紧至卡停';
      } else if (firstHw.iconKind === 'shelf-pin') {
        loupeKind = 'shelf-pin';
        caption = '四枚托钉插入同一水平排孔';
      } else if (firstHw.screwAxis) {
        loupeKind = 'cam-bolt';
        caption = '先用手垂直起牙，再交替收紧至贴面';
      }
      if (loupeKind) {
        const loupe: StepLoupe = { kind: loupeKind, anchorPos: firstHw.assembledPos, caption };
        step.loupe = loupe;
      }
    }

    // callouts (up to 3 structural groups in this step)
    const stepCallouts: StageCallout[] = [];
    const seenCodes = new Set<string>();
    for (const piece of stepPieces) {
      const code = piece.spec.partCode ?? piece.spec.ikeaCode ?? piece.spec.name;
      if (!code || seenCodes.has(code)) continue;
      seenCodes.add(code);
      const matching = stepPieces.filter((p) => (p.spec.partCode ?? p.spec.ikeaCode ?? p.spec.name) === code);
      stepCallouts.push({
        id: `${step.index}-${code}`,
        text: matching.length > 1 ? `${code} ${matching.length}×` : code,
        pos: piece.spec.assembledPos,
        partIds: matching.map((p) => p.spec.id),
      });
      if (stepCallouts.length >= 3) break;
    }
    if (stepCallouts.length) step.callouts = stepCallouts;

    // caution
    if (!step.caution) {
      if (idx === 0) {
        step.caution = { icon: 'protect', text: '在地板铺上外箱纸板或软垫，保护板面与地板' };
      } else if (hwPieces.some((p) => p.spec.ikeaCode === '#118331')) {
        step.caution = { icon: 'align', text: '箭头朝向连接销放入偏心轮，再顺时针拧紧至卡停' };
      } else if (isTall && idx === totalSteps - 1) {
        step.caution = { icon: 'wall', text: '务必按墙体材质自备膨胀栓上墙固定，防止柜体前倾' };
      } else if ((a.h >= 1.45 || a.w >= 1.3) && idx === Math.floor(totalSteps / 2)) {
        step.caution = { icon: 'two-people', text: '搬抬大尺寸板材或翻转柜体时建议两人配合' };
      }
    }

    // estimatedMinutesLeft
    step.estimatedMinutesLeft = Math.max(1, Math.round(a.item.estimatedMinutes * (1 - idx / totalSteps)));

    // Frame camera for this step's stagePose (if non-upright)
    if (step.stagePose && (step.stagePose.rot[0] !== 0 || step.stagePose.rot[1] !== 0 || step.stagePose.rot[2] !== 0)) {
      const visiblePieces = pieces.filter(({ spec }) => step.partOverrides
        ? spec.stepIndex === idx || Boolean(step.partOverrides[spec.id])
        : spec.stepIndex <= idx);
      const framed = framePieces(
        visiblePieces.length ? visiblePieces : stepPieces,
        (p) => ({ pos: p.spec.assembledPos, rot: p.spec.assembledRot }),
        step.stagePose,
        [0.52, 0.88, 1.15],
        0.78,
      );
      step.cameraPos = framed.pos;
      step.cameraTarget = framed.target;
    }
  });

  return { prepGuide, checklist };
}

// Full workbench explosion uses 2.25× travel, a 1.35× hardware gain, a selection boost and a
// 5.5 cm lift. Scale a long-stroke assembly as a unit to preserve guide axes
// and spacing between a panel, its fasteners and the receiving frame.
export function fitExplodeTravel(model: FurnitureModelDefinition): FurnitureModelDefinition {
  const longest = Math.max(...model.parts.map(part =>
    Math.hypot(...part.explodeOffset) * (2.25 * (part.category === 'hardware' ? 1.35 : 1) + .18)));
  const budget = 1.2 - .055 - .0065; // Include the hovering part’s vertical oscillation.
  if (longest <= budget) return model;
  const scale = budget / longest;
  return { ...model, parts: model.parts.map(part => ({
    ...part, explodeOffset: part.explodeOffset.map(v => v * scale) as Vec3,
  })) };
}

export function createParametricFurnitureModel(item: IkeaCatalogItem): FurnitureModelDefinition {
  const defaults = defaultBlueprints[item.category] ?? defaultBlueprints.storage;
  const source = item.blueprint ?? defaults;
  const recipe = { ...PARAMETRIC_RECIPES[item.id], ...source.recipe };
  const blueprint: ParametricBlueprint = { ...source, recipe };
  for (const key of ['shelves', 'drawers', 'doors', 'cols', 'rows'] as const) {
    if (recipe[key] !== undefined) blueprint[key] = recipe[key];
  }
  for (const key of ['hasGlass', 'hasLowerShelf'] as const) {
    if (recipe[key] !== undefined) blueprint[key] = recipe[key];
  }
  if (recipe.accentFinish !== undefined) blueprint.accentFinish = recipe.accentFinish;
  const minHeight = blueprint.archetype === 'step-stool' ? 12 : blueprint.archetype === 'seating-chair' || blueprint.archetype === 'four-leg-table' ? 18 : 22;
  const [w, d, h] = ([0, 1, 2] as const).map((index) =>
    bounded(blueprint.dimsCm?.[index], defaults.dimsCm[index], [20, 18, minHeight][index], [300, 180, 260][index]) / 100);
  const a = new Assembly(item, blueprint, w, d, h);
  const archetype = blueprint.archetype;
  if (['four-leg-table','office-desk','round-tray-table'].includes(archetype)
      && (recipe.legStyle || recipe.roundedTop !== undefined || recipe.hasApron !== undefined || recipe.hasCableTray !== undefined ||
          recipe.hasMonitorRiser !== undefined || recipe.doors !== undefined || recipe.drawers !== undefined || recipe.shelves !== undefined)) {
    recipeTable(a,archetype === 'round-tray-table');
  } else if (Object.keys(recipe).length && ['drawer-chest','cabinet-door','tall-bookcase','cube-grid-shelf'].includes(archetype)) {
    recipeCase(a);
  } else {
    (builders[archetype] ?? builders[defaults.archetype])(a);
  }
  const view = fitCamera(w, d, h);
  const hero = fitCamera(w, d, h, true);
  const buildTasks: BuildTask[] = [];
  const steps: StepSpec[] = a.stages.map(({ label, direction, undo, tip, tasks, stagePose, partOverrides, isolateParts, caution }, index) => {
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
      const kind = interaction ?? (primary.spec.ikeaCode === '#118331'
        ? 'cam-lock'
        : primary.spec.ikeaCode === '#101350'
          ? 'tap-hammer'
          : primary.spec.screwAxis ? 'screw' : 'snap');
      buildTasks.push({
        id: `${item.id}-task-${index + 1}-${i + 1}`,
        label: tasks.length === 1 ? label : primary.spec.name,
        sublabel: kind === 'cam-lock'
          ? '转动偏心锁扣至止位'
          : kind === 'screw'
            ? '长按拧紧，检查孔轴对齐'
            : align ? '旋转至接口和孔位对正' : direction,
        interaction: kind,
        ...(kind === 'tap-hammer' ? { tapCount: 3 } : {}),
        partIds: pieces.map(({ spec }) => spec.id),
        needsAlignment: Boolean(align),
        primaryPartId: primary.spec.id,
        hardwareHint: primary.spec.ikeaCode,
        guideStepIndex: index,
      });
    }
    return {
      index,
      title: label,
      disassembleTitle: undo.split('。')[0],
      description: direction,
      disassembleDescription: undo,
      tip,
      partIds: stageParts.map((part) => part.id),
      hardwareSummary: hardware.size
        ? [...hardware].map(([key, n]) => `${key} × ${n}`).join(' · ')
        : `构件 × ${stageParts.length}`,
      usesAllenKey: stageParts.some((p) => Boolean(p.screwAxis && p.ikeaCode !== '#118331')),
      cameraPos: view.pos,
      cameraTarget: view.target,
      stagePose: stagePose ?? uprightPose,
      partOverrides,
      ...(isolateParts ? { isolateParts } : {}),
      ...(caution ? { caution } : {}),
    };
  });

  const { prepGuide } = computeKnollingAndPrepGuide(a, steps);
  const parts = a.pieces.map(({ spec }) => spec);
  const hardwareCount = parts.filter(({ category }) => category === 'hardware').length;

  return fitExplodeTravel({
    meta: {
      id: item.id,
      series: item.series,
      cnName: item.cnName,
      subtitle: item.categoryLabel,
      articleNumber: item.articleNumber,
      category: item.category,
      categoryLabel: item.categoryLabel,
      dimensions: item.dimensions,
      materialSummary: item.material,
      difficulty: item.difficulty,
      estimatedMinutes: item.estimatedMinutes,
      partCount: parts.length - hardwareCount,
      hardwareCount,
      tagline: item.summary,
      swatchHex: item.swatchHex,
      ikeaUrl: item.ikeaCnUrl,
      floorRingRadius: Math.hypot(w, d) / 2 + Math.max(0.045, Math.min(w, d) * 0.13),
      defaultCameraPos: view.pos,
      defaultCameraTarget: view.target,
      heroCameraPos: hero.pos,
      heroCameraTarget: hero.target,
    },
    parts,
    steps,
    buildTasks,
    prepGuide,
    buildParts: () => {
      const palette = createStudioMaterialPalette();
      return new Map(a.pieces.map(({ spec, make }) => [spec.id, make(palette)]));
    },
  });
}
