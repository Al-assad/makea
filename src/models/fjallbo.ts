import * as THREE from 'three';
import {
  createBeveledBoard, createDowelGroup, createHexScrewGroup,
  createStudioMaterialPalette, finalizeBuiltPart, type StudioMaterialPalette, type StudioSurfaceKey,
} from '../three/materials';
import type {
  BuildInteractionKind, BuildTask, BuiltPartObject, FurnitureMeta, FurnitureModelDefinition,
  PartPose, PartSpec, PrepGuide, StepNeedItem, StepSpec, UnpackChecklistItem, Vec3,
} from '../types/furniture';
import { createPanelGeometry, rectangularOutline, type PanelBore } from './panelGeometry';

type Alignment = 'x' | 'y' | 'z';
type Sign = -1 | 1;
type GeometryPiece = {
  geometry: THREE.BufferGeometry;
  surface?: StudioSurfaceKey;
  at?: Vec3;
};
type Member = { spec: PartSpec; make: (palette: StudioMaterialPalette) => BuiltPartObject };
type Board = Member & { size: Vec3; bores: PanelBore[] };
type Section = { parts: Member[]; interaction: BuildInteractionKind; alignment?: Alignment; label?: string };
type Guide = { title: string; assemble: string; undo: string; tip: string; sections: Section[] };
type MetaInput = Omit<FurnitureMeta, 'partCount' | 'hardwareCount' | 'floorRingRadius' | 'defaultCameraPos' |
  'defaultCameraTarget' | 'heroCameraPos' | 'heroCameraTarget'>;

export const pair = [-1, 1] as const;
const zero: Vec3 = [0, 0, 0];
const quarter = Math.PI / 2;
const component = { x: 0, y: 1, z: 2 } as const;

export function solidBox(size: Vec3, at?: Vec3, surface?: StudioSurfaceKey): GeometryPiece {
  return { geometry: new THREE.BoxGeometry(...size), surface, at };
}

export function section(
  members: Member | Member[], interaction: BuildInteractionKind = 'snap',
  alignment?: Alignment, label?: string,
): Section {
  return { parts: Array.isArray(members) ? members : [members], interaction, alignment, label };
}

export function sideTravel(sign: Sign): Pick<PartSpec, 'explodeOffset' | 'approachOffset'> {
  return { explodeOffset: [sign * 0.18, 0, 0], approachOffset: [sign * 0.11, 0, 0] };
}

function camera([w, h, d]: Vec3, hero: boolean): { position: Vec3; target: Vec3 } {
  const target: Vec3 = [0, h * 0.50, 0];
  const direction = new THREE.Vector3(hero ? 0.60 : 0.71, h > w ? 0.24 : 0.47, 1).normalize();
  const right = new THREE.Vector3(0, 1, 0).cross(direction).normalize();
  const up = direction.clone().cross(right);
  const aperture = Math.tan(THREE.MathUtils.degToRad(17.5)) * (hero ? 0.86 : 0.79);
  let distance = 0;
  for (const x of pair) for (const y of pair) for (const z of pair) {
    const vertex = new THREE.Vector3(x * w / 2, y * h / 2, z * d / 2);
    const visible = Math.max(Math.abs(vertex.dot(right)) / 0.77, Math.abs(vertex.dot(up)));
    distance = Math.max(distance, vertex.dot(direction) + visible / aperture);
  }
  return {
    target,
    position: direction.multiplyScalar(distance).add(new THREE.Vector3(...target)).toArray(),
  };
}

export class FurnitureKit {
  readonly parts: Member[] = [];
  readonly guides: Guide[] = [];
  constructor(readonly id: string, readonly material: string) {}

  private add(key: string, name: string, dims: Vec3, center: Vec3, make: Member['make'], details: Partial<PartSpec> = {}): Member {
    const spec: PartSpec = {
      id: `${this.id}-${key}`, name, enName: key.replace(/-/g, ' '),
      dimensions: [dims[0], dims[2], dims[1]].map((m) => Math.round(m * 1000)).join(' × ') + ' mm',
      category: 'panel', material: this.material, iconKind: 'panel',
      tip: `对齐${name}的接口，接缝平齐后再固定。`,
      disassembleTip: `托住${name}，沿安装方向倒序移出并包好棱角。`,
      assembledPos: center, assembledRot: zero, stepIndex: -1,
      explodeOffset: [0, 0.13, 0.11], approachOffset: [0, 0.12, 0],
      ...details,
    };
    const member = { spec, make };
    this.parts.push(member);
    return member;
  }

  shape(
    key: string, name: string, dims: Vec3, center: Vec3, surface: StudioSurfaceKey,
    geometries: () => GeometryPiece[], details: Partial<PartSpec> = {},
  ): Member {
    return this.add(key, name, dims, center, (palette) => {
      const group = new THREE.Group();
      const meshes: THREE.Mesh[] = [];
      const edges: THREE.LineSegments[] = [];
      for (const { geometry, surface: override = surface, at = zero } of geometries()) {
        const mesh = new THREE.Mesh(geometry, palette[override].clone());
        mesh.position.set(...at);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        const outline = new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 37), palette.edge.clone());
        outline.position.copy(mesh.position);
        group.add(mesh, outline);
        meshes.push(mesh);
        edges.push(outline);
      }
      return finalizeBuiltPart(`${this.id}-${key}`, { group, meshes, edges }, details.category !== 'hardware');
    }, details);
  }

  board(
    key: string, name: string, size: Vec3, center: Vec3, surface: StudioSurfaceKey,
    details: Partial<PartSpec> = {}, chamfer = 0,
    extras?: () => GeometryPiece[], profile?: { outline: [number, number][]; rotation?: THREE.Euler; extrusion?: number; bevel?: number; faceOutline?: [number, number][] },
  ): Board {
    const bores: PanelBore[] = [];
    const member = this.shape(key, name, size, center, surface, () => {
      const [w, h, d] = size;
      const geometry = bores.length || profile
        ? createPanelGeometry(profile?.outline ?? rectangularOutline(w, d), profile?.extrusion ?? (profile?.rotation ? w : h), bores, profile)
        : chamfer ? createBeveledBoard(w, h, d, chamfer * 2.2, chamfer)
          : new THREE.BoxGeometry(w, h, d);
      return [{ geometry }, ...(extras?.() ?? [])];
    }, details);
    return { ...member, size, bores };
  }

  bore(part: Board, anchor: Vec3, axis: Alignment, side: Sign, profile: PanelBore['profile']) {
    const i = component[axis];
    const mouth = anchor.map((v, j) => v - part.spec.assembledPos[j]) as Vec3;
    mouth[i] = side * part.size[i] / 2;
    part.bores.push({ axis, side, mouth, profile });
  }

  screw(key: string, from: Board, into: Board, anchor: Vec3, axis: 'x' | 'y', face: Sign, code = '#105251') {
    const i = component[axis];
    const thickness = from.size[i];
    const shaft = thickness + 0.013;
    const boreRadius = 0.0040;
    const head = 0.0055;
    const reach = 0.018;
    this.bore(from, anchor, axis, face, [
      [0, head + 0.00045], [0.0043, head + 0.00045], [0.0043, boreRadius], [thickness, boreRadius],
    ]);
    this.bore(from, anchor, axis, face === 1 ? -1 : 1, [[0, boreRadius]]);
    this.bore(into, anchor, axis, face, [[0, boreRadius], [reach, boreRadius], [reach, 0]]);
    const center = [...anchor] as Vec3;
    center[i] = from.spec.assembledPos[i] + face * (thickness / 2 - 0.0021);
    const approach: Vec3 = [0, 0, 0];
    approach[i] = face * 0.085;
    const rot: Vec3 = axis === 'x' ? [0, 0, face * quarter] : [face === 1 ? Math.PI : 0, 0, 0];
    return this.add(key, '内六角框架螺丝', [head * 2, shaft, head * 2], center, (palette) => {
      const parts = createHexScrewGroup(shaft, palette.metal, palette.socket, palette.edge, head);
      parts.meshes.slice(-4).forEach((ring, index) => { ring.position.y = shaft * (0.43 + index * 0.14); });
      return finalizeBuiltPart(`${this.id}-${key}`, parts, false);
    }, {
      category: 'hardware', material: '镀锌钢', ikeaCode: code, iconKind: 'screw', trayGroup: code,
      screwAxis: axis, assembledRot: rot, approachOffset: approach,
      explodeOffset: approach.map((v) => v * 1.6) as Vec3,
      tip: '先将同一连接处的螺丝各旋入几牙，再交替收紧。',
      disassembleTip: '托住板件后逐颗退钉，将相同的螺丝放在一起。',
    });
  }

  dowel(key: string, below: Board, above: Board, anchor: Vec3, fromAbove: boolean) {
    const y = below.spec.assembledPos[1] + below.size[1] / 2;
    const center: Vec3 = [anchor[0], y, anchor[2]];
    const bore: PanelBore['profile'] = [[0, 0.00445], [0.0145, 0.00445], [0.0145, 0]];
    this.bore(below, center, 'y', 1, bore);
    this.bore(above, center, 'y', -1, bore);
    return this.add(key, '实木定位销', [0.0084, 0.028, 0.0084], center, (palette) =>
      finalizeBuiltPart(`${this.id}-${key}`, createDowelGroup(palette.dowel, palette.edge, 0.028), false, true),
    {
      category: 'hardware', material: '实木', ikeaCode: '#101350', iconKind: 'dowel',
      approachOffset: [0, fromAbove ? 0.054 : -0.054, 0], explodeOffset: [0, fromAbove ? 0.085 : -0.085, 0],
      trayGroup: 'wood-dowels', tip: '三次轻敲到位，留出另一端接合相邻板件。',
    });
  }

  stage(title: string, assemble: string, undo: string, tip: string, ...sections: Section[]) {
    this.guides.push({ title, assemble, undo, tip, sections });
  }

  finish(meta: MetaInput, bounds: Vec3): FurnitureModelDefinition {
    const view = camera(bounds, false);
    const hero = camera(bounds, true);
    const buildTasks: BuildTask[] = [];
    const steps = this.guides.map(({ title, assemble, undo, tip, sections }, index) => {
      const parts = sections.flatMap(({ parts }) => parts);
      parts.forEach(({ spec }) => { spec.stepIndex = index; });
      for (const [j, { parts, interaction, alignment, label }] of sections.entries()) {
        const primary = parts[0].spec;
        if (alignment) {
          primary.buildRotationSteps = 2;
          primary.buildRotateAxis = alignment;
        }
        buildTasks.push({
          id: `${this.id}-task-${index + 1}-${j + 1}`, label: label ?? (sections.length === 1 ? title : primary.name),
          sublabel: interaction === 'screw' ? '长按旋紧，对齐螺孔'
            : interaction === 'tap-hammer' ? '沿孔轴轻敲三次' : assemble,
          partIds: parts.map(({ spec }) => spec.id), primaryPartId: primary.id, needsAlignment: Boolean(alignment),
          guideStepIndex: index,
          interaction, ...(interaction === 'tap-hammer' ? { tapCount: 3 } : {}),
          hardwareHint: primary.ikeaCode ? `${primary.ikeaCode} × ${parts.length}` : undefined,
        });
      }
      return {
        index, title, disassembleTitle: undo.split('。')[0], description: assemble,
        disassembleDescription: undo, tip, partIds: parts.map(({ spec }) => spec.id),
        hardwareSummary: sections.map(({ parts }) => `${parts[0].spec.ikeaCode ?? parts[0].spec.name} × ${parts.length}`).join(' · '),
        cameraPos: view.position, cameraTarget: view.target,
        usesAllenKey: sections.some(({ interaction }) => interaction === 'screw'),
      };
    });
    const parts = this.parts.map(({ spec }) => spec);
    const hardwareCount = parts.filter(({ category }) => category === 'hardware').length;
    return {
      meta: {
        ...meta, partCount: parts.length - hardwareCount, hardwareCount,
        floorRingRadius: Math.hypot(bounds[0], bounds[2]) / 2 + 0.065,
        defaultCameraPos: view.position, defaultCameraTarget: view.target,
        heroCameraPos: hero.position, heroCameraTarget: hero.target,
      },
      parts, steps, buildTasks,
      buildParts: () => {
        const palette = createStudioMaterialPalette();
        return new Map(this.parts.map(({ spec, make }) => [spec.id, make(palette)]));
      },
    };
  }
}

/** Turned leveling foot with rubber glide pad, knurled nut collar & threaded steel stem */
export function adjustableFoot(
  kit: FurnitureKit, key: string, x: number, z: number, height: number, radius: number,
) {
  const rubber = Math.min(0.007, height * 0.40);
  const collar = 0.0055;
  const stem = height - rubber - collar;
  const stemR = radius * 0.45;
  const stemProfile = new THREE.LatheGeometry([
    [0, 0], [stemR, 0], [stemR * 0.88, stem * 0.28], [stemR, stem * 0.46],
    [stemR * 0.88, stem * 0.68], [stemR, stem * 0.88], [stemR * 0.72, stem], [0, stem],
  ].map(([r, y]) => new THREE.Vector2(r, y - stem / 2)), 16);
  return kit.shape(key, '可调橡胶地脚', [radius * 2, height, radius * 2], [x, height / 2, z], 'steel', () => [{
    geometry: new THREE.CylinderGeometry(radius, radius * 0.96, rubber, 24),
    at: [0, (rubber - height) / 2, 0], surface: 'rubber',
  }, {
    geometry: new THREE.CylinderGeometry(radius * 0.78, radius * 0.90, collar, 6),
    at: [0, rubber + (collar - height) / 2, 0], surface: 'steel',
  }, {
    geometry: stemProfile,
    at: [0, (rubber + collar) / 2, 0], surface: 'metal',
  }], {
    category: 'hardware', material: '钢制螺杆 · 防滑橡胶底面', iconKind: 'foot',
    explodeOffset: [Math.sign(x) * 0.08, -0.09, Math.sign(z) * 0.055],
    approachOffset: [0, -0.068, 0], trayGroup: 'adjustable-feet',
  });
}

export function steelRack(
  kit: FurnitureKit, width: number, depth: number, height: number, tube: number, floor: number, levels: number[],
) {
  const columnX = (width - tube) / 2;
  const columnZ = (depth - tube) / 2;
  const finish = 'matteCharcoal';
  const columns = pair.flatMap((side, i) => pair.map((end, j) =>
    kit.board(`column-${i}-${j}`, `${i ? '右' : '左'}${j ? '前' : '后'}方钢立柱`, [tube, height - floor, tube],
      [side * columnX, (height + floor) / 2, end * columnZ], finish,
      { ...sideTravel(side), explodeOffset: [side * .18, 0, end * .10], category: 'frame', material: '炭黑粉末涂层钢', iconKind: 'leg' })));
  const feet = columns.map(({ spec }, i) =>
    adjustableFoot(kit, `foot-${i}`, spec.assembledPos[0], spec.assembledPos[2], floor, tube * 0.49));
  const across = levels.map((y, i) => pair.map((end, j) =>
    kit.board(`cross-${i}-${j}`, `${j ? '前' : '后'}托横梁 ${i + 1}`, [width - tube * 2, tube, tube],
      [0, y, end * columnZ], finish, {
        category: 'rail', material: '炭黑粉末涂层钢', iconKind: 'rail-pair',
        explodeOffset: [0, 0.03, end * (0.17 + i * 0.025)], approachOffset: [0, 0, end * 0.13],
      })));
  const returns = levels.map((y, i) => pair.map((side, j) =>
    kit.board(`return-${i}-${j}`, `${j ? '右' : '左'}侧托条 ${i + 1}`, [tube, tube, depth - tube * 2],
      [side * columnX, y, 0], finish,
      { ...sideTravel(side), explodeOffset: [side * .09, .045, 0], category: 'rail', material: '炭黑粉末涂层钢', iconKind: 'rail-pair' })));
  const fasteners = across.map((pairOfRails, level) => pairOfRails.flatMap((beam, j) => pair.map((side, i) =>
    kit.screw(`screw-${level}-${i}-${j}`, columns[i * 2 + j], beam, beam.spec.assembledPos, 'x', side))));
  return { columns, feet, across, returns, fasteners, columnX, columnZ };
}

// ---------------------------------------------------------------------------
// FJÄLLBO 103.392.94 Open Shelving Unit (100 × 36 × 136 cm)
// ---------------------------------------------------------------------------

const W = 1.000, H = 1.360, D = 0.360;
const TUBE = 0.020, TUBE_DEPTH = 0.018, FOOT = 0.024, WOOD = 0.018;
const POST_X = (W - TUBE) / 2, POST_Z = 0.168;
const steel = 'matteCharcoal';
const kit = new FurnitureKit('fjallbo', '炭黑粉末涂层钢');
const levels = [0.114, 0.520, 0.931, H - WOOD];
const span = POST_X - TUBE;
const railDepth = POST_Z * 2 - TUBE_DEPTH;
const outerX = [-POST_X, 0, POST_X];
const columnH = H - WOOD - FOOT;

// A: Six square steel columns with top protective end-caps & bottom foot-insert sleeves
const columns = outerX.map((x, i) => pair.map((end, j) =>
  kit.board(`column-${i}-${j}`, `${['左', '中', '右'][i]}${j ? '前' : '后'}方钢立柱`,
    [TUBE, columnH, TUBE_DEPTH], [x, (H - WOOD + FOOT) / 2, end * POST_Z], steel, {
      category: 'frame', iconKind: 'leg', material: '炭黑粉末涂层钢',
      approachOffset: [i === 1 ? 0 : Math.sign(x) * 0.12, 0, end * 0.08],
      explodeOffset: [i === 1 ? 0 : Math.sign(x) * 0.22, i === 1 ? 0.04 : 0, end * 0.15],
    }, 0, () => [
      solidBox([TUBE * 0.92, 0.0025, TUBE_DEPTH * 0.92], [0, columnH / 2 + 0.00125, 0], 'rubber'),
      { geometry: new THREE.CylinderGeometry(0.0052, 0.0052, 0.003, 14), at: [0, -columnH / 2 - 0.001, 0], surface: 'steel' as const },
    ])));

const feet = columns.flat().map(({ spec }, i) =>
  adjustableFoot(kit, `foot-${i}`, spec.assembledPos[0], spec.assembledPos[2], FOOT, 0.0089));

// B: Sixteen horizontal cross rails (left/right bays × front/back × 4 levels) with centre-post weld collars
const rails = levels.map((y, level) => pair.map((end, j) => pair.map((side, i) =>
  kit.board(`rail-${level}-${j}-${i}`, `${j ? '前' : '后'}${i ? '右' : '左'}横梁 ${level + 1}`,
    [span, TUBE, TUBE_DEPTH], [side * POST_X / 2, y - TUBE / 2, end * POST_Z], steel, {
      category: 'rail', iconKind: 'rail-pair', material: '炭黑粉末涂层钢',
      explodeOffset: [side * 0.08, 0.02 + level * 0.015, end * (0.17 + level * 0.025)],
      approachOffset: [0, 0, end * 0.11],
    }, 0, () => [
      solidBox([0.004, TUBE * 0.82, TUBE_DEPTH * 0.82], [-side * (span / 2 - 0.002), 0, 0], 'steel'),
    ]))));

// C: Eight side returns + one bottom mesh centre stay
const returns = levels.map((y, level) => pair.map((s, i) =>
  kit.board(`return-${level}-${i}`, `${i ? '右' : '左'}侧框横撑 ${level + 1}`, [TUBE, TUBE, railDepth],
    [s * POST_X, y - TUBE / 2, 0], steel, {
      category: 'rail', iconKind: 'rail-pair', material: '炭黑粉末涂层钢',
      approachOffset: [s * 0.11, 0, 0], explodeOffset: [s * 0.21, 0.015 * level, 0],
    })));

const frameScrews = rails.map((row, level) =>
  row.flatMap((beamPair, j) => beamPair.map((beam, i) => {
    const screw = kit.screw(
      `frame-screw-${level}-${j}-${i}`, columns[i === 0 ? 0 : 2][j], beam, beam.spec.assembledPos, 'x', pair[i], '#105251',
    );
    screw.spec.material = '深灰钢 · 内六角';
    screw.spec.explodeOffset = [pair[i] * 0.29, 0, (j ? 1 : -1) * 0.05];
    return screw;
  })).reverse());

// D: Eight curved corner gusset brackets + 16 hex socket screws
const plateT = 0.0014;
const plateZ = POST_Z + TUBE_DEPTH / 2 + plateT / 2;
const gussetW = 0.087, drop = 0.080;
const gussetRot = new THREE.Euler(quarter, 0, 0);

function gussetOutline(inward: Sign): [number, number][] {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(gussetW, 0);
  shape.lineTo(gussetW, 0.012);
  shape.bezierCurveTo(0.050, 0.012, 0.021, 0.038, 0.021, drop);
  shape.lineTo(0, drop);
  shape.closePath();
  const points = shape.getPoints(18).slice(0, -1).map(({ x, y }) => new THREE.Vector2(inward * x, y));
  if (THREE.ShapeUtils.isClockWise(points)) points.reverse();
  return points.map(({ x, y }) => [x, y]);
}

const gussets = levels.map((y, level) => pair.map((side, i) => {
  const x = side * W / 2;
  const inward: Sign = side === 1 ? -1 : 1;
  const plate = kit.board(
    `gusset-${level}-${i}`, `第 ${level + 1} 层${i ? '右' : '左'}内凹弧形角码`,
    [gussetW, drop, plateT], [x, y - 0.001, plateZ], steel, {
      category: 'rail', iconKind: 'rail-hole', material: '炭黑粉末涂层钢',
      approachOffset: [0, 0, 0.085], explodeOffset: [side * 0.09, -0.04 + level * 0.015, 0.21],
    }, 0, undefined, { outline: gussetOutline(inward), rotation: gussetRot, extrusion: plateT });
  const positions: Vec3[] = [
    [x + inward * 0.069, y - 0.007, plateZ],
    [x + inward * 0.010, y - 0.060, plateZ],
  ];
  const receivers = [rails[level][1][i], columns[i === 0 ? 0 : 2][1]];
  const face = plateZ + plateT / 2;
  const fasteners = positions.map(([px, py, pz], index) => {
    const r = 0.00225;
    const anchor: Vec3 = [px, py, pz];
    kit.bore(plate, anchor, 'z', 1, [[0, r], [plateT, r]]);
    kit.bore(plate, anchor, 'z', -1, [[0, r]]);
    kit.bore(receivers[index], anchor, 'z', 1, [[0, r], [0.009, r], [0.009, 0]]);
    return kit.shape(`gusset-screw-${level}-${i}-${index}`, '弧形角码内六角螺钉',
      [0.0063, 0.0063, 0.010], [px, py, face + 0.00085], 'steel', () => [
        { geometry: new THREE.CylinderGeometry(0.0032, 0.0030, 0.0017, 20), surface: 'steel' },
        { geometry: new THREE.CylinderGeometry(0.00175, 0.00175, 0.0085, 16), at: [0, 0.0051, 0], surface: 'metal' },
        { geometry: new THREE.CylinderGeometry(0.0012, 0.0012, 0.00016, 6), at: [0, -0.00081, 0], surface: 'socket' },
      ], {
        category: 'hardware', iconKind: 'screw', material: '深灰钢 · 内六角', ikeaCode: '#100372',
        screwAxis: 'z', assembledRot: [-quarter, 0, 0],
        approachOffset: [0, 0, 0.064], explodeOffset: [side * 0.11, -0.03 + level * 0.015, 0.30],
        trayGroup: 'gusset-screws', tip: '用内六角扳手把角码贴紧后再收紧。',
      });
  });
  return { plate, fasteners };
}));

// E: Bottom welded steel mesh shelf + centre stay beam
const weldW = W - TUBE * 2;
const meshT = 0.004;
const centreBeam = kit.board('mesh-centre-stay', '底层钢网中横撑', [0.014, 0.013, railDepth],
  [0, levels[0] - meshT - 0.0065, 0], steel, {
    category: 'rail', iconKind: 'rail-pair', material: '炭黑粉末涂层钢',
    explodeOffset: [0, -0.09, 0.12], approachOffset: [0, -0.06, 0],
  });

function shelfGrille(): GeometryPiece[] {
  const rim = 0.006;
  const horizontal = weldW - 2 * rim;
  const vertical = railDepth - 2 * rim;
  const wire = 0.00145;
  const n = 105;
  const pitch = (horizontal - wire) / (n - 1);
  const xs = Array.from({ length: n }, (_, i) => -horizontal / 2 + wire / 2 + i * pitch);
  const zs = Array.from({ length: 33 }, (_, i) => -vertical / 2 + vertical * (i + 1) / 34);
  return [
    ...pair.map((s) => solidBox([weldW, meshT, rim], [0, 0, s * (railDepth - rim) / 2])),
    ...pair.map((s) => solidBox([rim, meshT, vertical], [s * (weldW - rim) / 2, 0, 0])),
    ...pair.flatMap((sx) => pair.map((sz) =>
      solidBox([0.022, 0.002, 0.018], [sx * (weldW / 2 - 0.014), -meshT / 2 - 0.001, sz * (railDepth / 2 - 0.012)], 'steel'))),
    ...xs.map((x) => solidBox([wire, meshT, vertical], [x, 0, 0])),
    ...zs.map((z) => solidBox([horizontal, 0.0013, wire], [0, (meshT + 0.0013) / 2, z])),
  ];
}
const mesh = kit.shape('bottom-mesh', '整张底层炭黑钢网板', [weldW, meshT + 0.0013, railDepth],
  [0, levels[0] - meshT / 2, 0], steel, shelfGrille, {
    material: '炭黑粉末涂层钢网', iconKind: 'panel',
    explodeOffset: [0, 0.04, 0.28], approachOffset: [0, 0.075, 0],
    tip: '将网板平稳落入底层钢框，让中横撑托住中线。',
  });

// F: Three walnut-stained solid pine shelves (middle two notched for centre posts; top board caps full width)
const shelves = levels.slice(1).map((y, i) => {
  const crown = i === 2;
  const bevel = 0.0012;
  const w = crown ? W : W - TUBE * 2 - 0.001;
  const d = crown ? D : D - 0.007;
  function notch(inset: number): [number, number][] {
    const x = w / 2 - inset, z = d / 2 - inset;
    const slit = TUBE / 2 + 0.001 + inset, heel = POST_Z - TUBE_DEPTH / 2 - 0.001 - inset;
    return [[-x, -z], [-slit, -z], [-slit, -heel], [slit, -heel], [slit, -z], [x, -z],
      [x, z], [slit, z], [slit, heel], [-slit, heel], [-slit, z], [-x, z]];
  }
  return kit.board(`walnut-${i}`, `深胡桃棕实木${crown ? '顶板' : `层板 ${i + 2}`}`,
    [w, WOOD, d], [0, y + WOOD / 2, 0], 'walnut', {
      material: '深暖胡桃棕实木', iconKind: crown ? 'panel-wide' : 'panel',
      explodeOffset: [0, 0.08 + i * 0.075, 0.14 + i * 0.03], approachOffset: [0, 0.12, 0],
    }, bevel, () => pair.map((z) =>
      solidBox([w - 0.04, 0.0006, 0.0012], [0, WOOD / 2 - 0.0002, z * d * 0.17], 'blackBrown')),
    crown ? undefined : { outline: notch(0), bevel, faceOutline: notch(bevel) });
});

// ---------------------------------------------------------------------------
// 7 Guide Steps (aligned with flagshipLocale.ts) & 18 Grouped Build Tasks
// ---------------------------------------------------------------------------

kit.stage('扣上六只调平脚', '六只橡胶垫朝地。压好地脚后，检查中柱和四角一样稳。', '用软垫托住钢架，逐只取下地脚。', '先保持六个地脚的高度一致，再微调找平。',
  section(feet, 'click-latch', undefined, '扣入并预调六只地脚'));
kit.stage('立起四角和正中立柱', '辨认左、中、右三对钢柱，前后中柱都对准两跨分界。', '平放钢架，扶住相邻立柱再逐对拆分。', '六根钢柱都应垂直。',
  ...columns.map((row, i) => section(row, 'snap', 'y', ['立起左侧两柱', '立起正中两柱', '立起右侧两柱'][i])));
kit.stage('合拢四层钢框', '从下至上对齐前后横梁和侧撑，让横梁分别接到外柱与中柱。', '扶住立柱，由上到下取下横梁和侧撑。', '底层中横撑在钢网下方，顶框的上沿用来托住整张顶板。',
  ...rails.map((row, i) => section([...row.flat(), ...returns[i], ...(i === 0 ? [centreBeam] : [])], 'snap', undefined, `合拢第 ${i + 1} 层钢框`)));
kit.stage('锁紧钢框内六角螺丝', '从四角分别起牙，沿四层对称锁紧。', '卸下层板和角码后，托住框架再逐层松开螺丝。', '看见钢框角缝齐平再拧到底。',
  ...frameScrews.map((row, i) => section(row, 'screw', undefined, `锁紧第 ${i + 1} 层横梁`)));
kit.stage('就位并锁紧八枚弧形角码', '凹弧朝向跨内下方。每个角码先贴住正面，再旋紧横梁和立柱各一颗螺钉。', '扶住角码，先退两颗短螺钉，再从正面取下钢片。', '角码贴在四层的正面外角。',
  section(gussets.flat().map(({ plate }) => plate), 'snap', undefined, '贴合八枚正面弧形角码'),
  section(gussets.flat().flatMap(({ fasteners }) => fasteners).reverse(), 'screw', undefined, '锁紧十六颗角码短螺钉'));
kit.stage('扣入底层钢网板', '托住整张网板，从上方放进钢框，检查底部中横撑贴住网板中线。', '双手托住网板两端，松开卡点后抬出。', '最底层的重量应由钢框与中横撑共同承托。',
  section(mesh, 'click-latch', undefined, '扣入整张底层炭黑钢网板'));
kit.stage('安放三块深胡桃棕木板', '中间两层木板的缺口对准正中钢柱，最上方整板盖在顶框上。', '先平抬顶板，再托住中间两层按倒序取出。', '让三层饰面朝上，检查木板前缘与框架平齐。',
  ...shelves.map((shelf, i) => section(shelf, 'snap', undefined, ['安放第 2 层实木层板', '安放第 3 层实木层板', '盖合深胡桃棕实木顶板'][i])));

const baseModel = kit.finish({
  id: 'fjallbo', series: 'FJÄLLBO', cnName: '耶伯 搁架单元', articleNumber: '103.392.94',
  category: 'shelf', categoryLabel: '书架与搁架', dimensions: '100 × 36 × 136 cm',
  subtitle: '六柱开放钢架 · 深胡桃棕木板 · 底层钢网',
  materialSummary: '炭黑方钢管 · 八枚内凹弧角码 · 三块深胡桃棕实木板 · 底层钢网',
  difficulty: '适中', estimatedMinutes: 35,
  tagline: '前后中柱分出左右两跨，弧形角码托起三层深胡桃棕木板，底层是一整张钢网。',
  swatchHex: '#6F4B36',
  ikeaUrl: 'https://www.ikea.cn/cn/zh/p/fjaellbo-ye-bo-ge-jia-dan-yuan-hei-se-10339294/',
}, [W, H, D]);

// ---------------------------------------------------------------------------
// Flagship Prep Guide, Flat-Lay Knolling, Callouts & Loupe Closeups
// ---------------------------------------------------------------------------

type Code = 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
type Catalogue = Record<string, { name: string; spec: string; icon: string; members: Member[] }>;

const allColumns = columns.flat();
const allRails = rails.flat(2);
const allCrosses = [...returns.flat(), centreBeam];
const allGussets = gussets.flat().map((g) => g.plate);
const allGussetScrews = gussets.flat().flatMap((g) => g.fasteners);
const allFrameScrews = frameScrews.flat();

const componentGroups: Record<Code, Catalogue[string]> = {
  A: { name: '方钢立柱', spec: '132 × 2 × 1.8 cm', icon: 'leg', members: allColumns },
  B: { name: '钢框横梁', spec: '47 × 2 × 1.8 cm', icon: 'rail-pair', members: allRails },
  C: { name: '侧框横撑与网底中撑', spec: '32 × 2 × 1.8 cm', icon: 'rail-pair', members: allCrosses },
  D: { name: '内凹弧形角码', spec: '87 × 80 × 1.4 mm', icon: 'rail-hole', members: allGussets },
  E: { name: '底层炭黑钢网板', spec: '96 × 32.4 × 0.5 cm', icon: 'panel', members: [mesh] },
  F: { name: '深胡桃棕实木板', spec: '100 × 36 × 1.8 cm', icon: 'panel-wide', members: shelves },
};

const hardwareGroups = {
  foot: { name: '可调橡胶地脚', spec: 'Ø 18 × 24 mm', icon: 'foot', members: feet },
  'frame-screw': { name: '钢框内六角螺栓', spec: 'M6 × 31 mm', icon: 'screw', members: allFrameScrews },
  'gusset-screw': { name: '弧形角码短螺钉', spec: 'M5 × 10 mm', icon: 'screw', members: allGussetScrews },
} satisfies Catalogue;

// 100% parts flat-lay unpack coordinates (non-overlapping studio knolling grid)
allColumns.forEach(({ spec }, i) => {
  spec.unpackPos = [-1.42 + i * 0.055, TUBE_DEPTH / 2, 0];
  spec.unpackRot = [quarter, 0, 0];
});
allRails.forEach(({ spec }, i) => {
  const row = Math.floor(i / 2);
  const col = i % 2;
  spec.unpackPos = [-0.72 + col * 0.50, TUBE / 2, -0.58 + row * 0.055];
  spec.unpackRot = zero;
});
allCrosses.forEach(({ spec }, i) => {
  spec.unpackPos = [-0.94 + i * 0.052, TUBE / 2, 0.14];
  spec.unpackRot = zero;
});
allGussets.forEach(({ spec }, i) => {
  spec.unpackPos = [-0.36 + (i % 4) * 0.125, plateT / 2, 0.12 + Math.floor(i / 4) * 0.125];
  spec.unpackRot = [-quarter, 0, 0];
});
mesh.spec.unpackPos = [0.44, meshT / 2, -0.44];
mesh.spec.unpackRot = zero;
shelves.forEach(({ spec }, i) => {
  spec.unpackPos = [0.44, WOOD / 2, -0.02 + i * 0.41];
  spec.unpackRot = zero;
});
feet.forEach(({ spec }, i) => {
  spec.unpackPos = [-0.34 + i * 0.052, FOOT / 2, -0.10];
  spec.unpackRot = zero;
});
allFrameScrews.forEach(({ spec }, i) => {
  spec.unpackPos = [-0.36 + (i % 8) * 0.052, 0.0055, 0.44 + Math.floor(i / 8) * 0.055];
  spec.unpackRot = [quarter, 0, 0];
});
allGussetScrews.forEach(({ spec }, i) => {
  spec.unpackPos = [-0.36 + (i % 8) * 0.052, 0.0032, 0.62 + Math.floor(i / 8) * 0.045];
  spec.unpackRot = [quarter, 0, 0];
});

const checklist: UnpackChecklistItem[] = [
  ...(Object.keys(componentGroups) as Code[]).map((code) => {
    const group = componentGroups[code];
    group.members.forEach(({ spec }) => {
      spec.partCode = code;
      spec.specDetail = group.spec;
    });
    return {
      id: code, code, name: group.name, spec: group.spec, qty: group.members.length,
      iconKind: group.icon, partIds: group.members.map(({ spec }) => spec.id), isHardware: false,
    };
  }),
  ...(Object.entries(hardwareGroups)).map(([key, group]) => {
    group.members.forEach(({ spec }) => { spec.specDetail = group.spec; });
    return {
      id: key, name: group.name, spec: group.spec, qty: group.members.length,
      iconKind: group.icon, partIds: group.members.map(({ spec }) => spec.id), isHardware: true,
    };
  }),
];

const tools: PrepGuide['tools'] = [
  {
    id: 'allen-key', name: '4 mm 内六角扳手（附带）', iconKind: 'allen-key', required: true,
    workaround: '包装内附 L 型内六角扳手；也可用带 H4 六角批头的手动棘轮螺丝刀，拧 32 颗螺栓更省力。',
  },
  {
    id: 'wrench', name: '扁口小扳手（调平脚用）', iconKind: 'screwdriver', required: false,
    workaround: '装好搁架立稳后，用手或薄片扳手微调六角地脚环即可消除地面轻微不平。',
  },
  {
    id: 'cardboard', name: '铺地纸箱/软垫', iconKind: 'panel-wide', required: false,
    workaround: '把拆开的外包装瓦楞纸箱摊平在地上，能防止黑钢烤漆划伤地板或蹭掉边角涂层。',
  },
];

function pose(pos: Vec3, rot: Vec3 = zero): PartPose { return { pos, rot }; }
function matrix(p: PartPose) {
  return new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...p.rot)).setPosition(...p.pos);
}
function boundsOf(p: PartSpec): Vec3 {
  if (p.id === mesh.spec.id) return [weldW, 0.02, railDepth];
  if (p.partCode === 'F') return [W, WOOD, D];
  if (p.partCode === 'A') return [TUBE, columnH, TUBE_DEPTH];
  if (p.partCode === 'B') return [span, TUBE, TUBE_DEPTH];
  if (p.partCode === 'C') return [TUBE, TUBE, railDepth];
  if (p.partCode === 'D') return [gussetW, drop, plateT];
  return [0.05, 0.05, 0.05];
}
function frame(ps: PartSpec[], placement: (p: PartSpec) => PartPose, stage: PartPose, direction: Vec3) {
  const vertices: THREE.Vector3[] = [];
  for (const p of ps) {
    const dims = boundsOf(p);
    const m = matrix(stage).multiply(matrix(placement(p)));
    for (const x of pair) for (const y of pair) for (const z of pair) {
      vertices.push(new THREE.Vector3(x * dims[0] / 2, y * dims[1] / 2, z * dims[2] / 2).applyMatrix4(m));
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
  return { cameraPos: forward.multiplyScalar(distance).add(center).toArray() as Vec3, cameraTarget: center.toArray() as Vec3 };
}

const upright = pose(zero);
const unpackView = frame(baseModel.parts, (p) => pose(p.unpackPos!, p.unpackRot!), upright, [0.08, 2.75, 1.05]);
const prepGuide: PrepGuide = {
  tools, checklist,
  floorSpace: '2.6 × 1.8 米空地',
  people: '1–2 人（合拢四层钢框时建议两人扶稳）',
  notInBoxNote: '如需贴墙增加防倾倒固定，请按家里墙体材质（砖墙/石膏板/混凝土）另行选配膨胀栓与墙钉。',
  unpackCameraPos: unpackView.cameraPos,
  unpackCameraTarget: unpackView.cameraTarget,
  unpackCallouts: (Object.keys(componentGroups) as Code[]).map((code) => {
    const group = componentGroups[code];
    const pos = [...group.members[0].spec.unpackPos!] as Vec3;
    pos[1] += 0.05;
    return {
      id: code, text: group.members.length > 1 ? `${code} ${group.members.length}×` : code,
      pos, partIds: group.members.map(({ spec }) => spec.id),
    };
  }),
};

const stepMinutes = [35, 30, 23, 16, 10, 5, 2];
const stepCautions: Record<number, StepSpec['caution']> = {
  0: { icon: 'protect', text: '在地面铺上外箱纸板，保持六个调平脚的基准高度一致' },
  1: { icon: 'align', text: '正中两根立柱对准两跨分界处，六柱孔位方向一致' },
  2: { icon: 'align', text: '底层中横撑位于钢网下方，顶框上沿齐平承托整张顶板' },
  3: { icon: 'align', text: '各层内六角螺栓先带丝几牙找正，确认方正再对称拧紧' },
  4: { icon: 'align', text: '角码贴在四层正面外角，凹弧朝向跨内下方' },
  5: { icon: 'protect', text: '双手平抬钢网落进底层框内，让中横撑托住网板中线' },
  6: { icon: 'align', text: '中间两层木板缺口对准正中立柱，顶板整块盖在顶框上' },
};
const stepBadges: Record<number, StepSpec['hardwareBadge']> = {
  0: { iconKind: 'foot', count: 6 },
  3: { iconKind: 'screw', count: 16 },
  4: { iconKind: 'screw', count: 16 },
};
const stepLoupes: Record<number, StepSpec['loupe']> = {
  3: { kind: 'cam-bolt', anchorPos: allFrameScrews[0].spec.assembledPos, caption: '内六角螺栓先带丝对齐，框架方正后再锁紧' },
  4: { kind: 'wall-bracket', anchorPos: gussets[3][0].plate.spec.assembledPos, caption: '弧形角码凹弧朝内下方，两颗短螺钉贴紧立柱与横梁' },
};
const stepCallouts: Record<number, StepSpec['callouts']> = {
  1: [{ id: 'A', text: 'A 6×', pos: columns[0][1].spec.assembledPos, partIds: allColumns.map(({ spec }) => spec.id) }],
  2: [
    { id: 'B', text: 'B 16×', pos: rails[0][1][0].spec.assembledPos, partIds: allRails.map(({ spec }) => spec.id) },
    { id: 'C', text: 'C 9×', pos: returns[0][0].spec.assembledPos, partIds: allCrosses.map(({ spec }) => spec.id) },
  ],
  4: [{ id: 'D', text: 'D 8×', pos: gussets[3][0].plate.spec.assembledPos, partIds: allGussets.map(({ spec }) => spec.id) }],
  5: [{ id: 'E', text: 'E', pos: mesh.spec.assembledPos, partIds: [mesh.spec.id] }],
  6: [{ id: 'F', text: 'F 3×', pos: shelves[0].spec.assembledPos, partIds: shelves.map(({ spec }) => spec.id) }],
};

for (const step of baseModel.steps) {
  const stepParts = baseModel.parts.filter((p) => p.stepIndex === step.index);
  const needs: StepNeedItem[] = [];
  for (const item of checklist) {
    const matches = stepParts.filter((p) => item.partIds.includes(p.id));
    if (matches.length) {
      needs.push({
        iconKind: item.iconKind, code: item.code, name: item.name, spec: item.spec,
        qty: String(matches.length), highlightPartIds: matches.map((p) => p.id),
      });
    }
  }
  if (step.index === 0) needs.push({ iconKind: tools[2].iconKind, name: tools[2].name, qty: '1' });
  if (step.index === 3 || step.index === 4) needs.push({ iconKind: tools[0].iconKind, name: tools[0].name, qty: '1' });

  const visible = baseModel.parts.filter((p) => p.stepIndex <= step.index);
  const cam = frame(visible, (p) => pose(p.assembledPos, p.assembledRot), upright,
    step.index < 2 ? [0.64, 0.44, 1.0] : [0.71, 0.24, 1.0]);

  step.stagePose = upright;
  step.needItems = needs;
  step.estimatedMinutesLeft = stepMinutes[step.index];
  step.hardwareBadge = stepBadges[step.index];
  step.caution = stepCautions[step.index];
  step.loupe = stepLoupes[step.index];
  step.callouts = stepCallouts[step.index];
  step.cameraPos = cam.cameraPos;
  step.cameraTarget = cam.cameraTarget;
  step.disassembleTip = step.disassembleDescription;
  step.hardwareSummary = needs.filter((n) => n.qty).map((n) => `${n.name} × ${n.qty}`).join(' · ');
}

export const fjallboModel: FurnitureModelDefinition = {
  ...baseModel,
  prepGuide,
};
