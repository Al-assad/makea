import * as THREE from 'three';
import {
  createBeveledBoard, createDowelGroup, createHexScrewGroup,
  createStudioMaterialPalette, finalizeBuiltPart, type StudioMaterialPalette, type StudioSurfaceKey,
} from '../three/materials';
import type {
  BuildInteractionKind, BuildTask, BuiltPartObject, FurnitureMeta, FurnitureModelDefinition, PartSpec, Vec3,
} from '../types/furniture';
import { createPanelGeometry, rectangularOutline, type PanelBore } from './lack';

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
    const rot: Vec3 = axis === 'x' ? [0, 0, face * Math.PI / 2] : [face === 1 ? Math.PI : 0, 0, 0];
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

export function adjustableFoot(
  kit: FurnitureKit, key: string, x: number, z: number, height: number, radius: number,
) {
  const rubber = Math.min(0.007, height * 0.40);
  const collar = 0.005;
  return kit.shape(key, '可调橡胶地脚', [radius * 2, height, radius * 2], [x, height / 2, z], 'steel', () => [{
    geometry: new THREE.CylinderGeometry(radius, radius, rubber, 24),
    at: [0, (rubber - height) / 2, 0], surface: 'rubber',
  }, {
    geometry: new THREE.CylinderGeometry(radius * 0.80, radius * 0.91, collar, 24),
    at: [0, rubber + (collar - height) / 2, 0],
  }, {
    geometry: new THREE.CylinderGeometry(radius * 0.46, radius * 0.46, height - rubber - collar, 18),
    at: [0, (rubber + collar) / 2, 0],
  }], {
    category: 'hardware', material: '钢制螺杆 · 防滑橡胶底面', iconKind: 'foot',
    explodeOffset: [Math.sign(x) * 0.07, -0.075, Math.sign(z) * 0.045],
    approachOffset: [0, -0.066, 0], trayGroup: 'adjustable-feet',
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
      { ...sideTravel(side), category: 'frame', material: '炭黑粉末涂层钢', iconKind: 'leg' })));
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
      { ...sideTravel(side), category: 'rail', material: '炭黑粉末涂层钢', iconKind: 'rail-pair' })));
  const fasteners = across.map((pairOfRails, level) => pairOfRails.flatMap((beam, j) => pair.map((side, i) =>
    kit.screw(`screw-${level}-${i}-${j}`, columns[i * 2 + j], beam, beam.spec.assembledPos, 'x', side))));
  return { columns, feet, across, returns, fasteners, columnX, columnZ };
}

const W = 1.000, H = 1.360, D = 0.360;
const TUBE = 0.020, TUBE_DEPTH = 0.018, FOOT = 0.024, WOOD = 0.018;
const POST_X = (W - TUBE) / 2, POST_Z = 0.168;
const steel = 'matteCharcoal';
const kit = new FurnitureKit('fjallbo', '炭黑粉末涂层钢 · 深暖胡桃棕饰面');
const levels = [0.114, 0.520, 0.931, H - WOOD];
const span = POST_X - TUBE;
const railDepth = POST_Z * 2 - TUBE_DEPTH;
const outerX = [-POST_X, 0, POST_X];

const columns = outerX.map((x, i) => pair.map((end, j) =>
  kit.board(`column-${i}-${j}`, `${['左', '中', '右'][i]}${j ? '前' : '后'}方钢立柱`,
    [TUBE, H - WOOD - FOOT, TUBE_DEPTH], [x, (H - WOOD + FOOT) / 2, end * POST_Z], steel, {
      ...sideTravel(i === 0 ? -1 : 1), category: 'frame', iconKind: 'leg',
      approachOffset: [i === 1 ? 0 : Math.sign(x) * 0.12, 0, end * 0.08],
      explodeOffset: [i === 1 ? 0 : Math.sign(x) * 0.16, 0, end * 0.15],
    })));
const feet = columns.flat().map(({ spec }, i) =>
  adjustableFoot(kit, `foot-${i}`, spec.assembledPos[0], spec.assembledPos[2], FOOT, 0.0089));

const rails = levels.map((y, level) => pair.map((end, j) => pair.map((side, i) =>
  kit.board(`rail-${level}-${j}-${i}`, `${j ? '前' : '后'}${i ? '右' : '左'}横梁 ${level + 1}`,
    [span, TUBE, TUBE_DEPTH], [side * POST_X / 2, y - TUBE / 2, end * POST_Z], steel, {
      category: 'rail', iconKind: 'rail-pair',
      explodeOffset: [side * 0.07, 0.02, end * 0.16], approachOffset: [0, 0, end * 0.11],
    }))));
const returns = levels.map((y, level) => pair.map((s, i) =>
  kit.board(`return-${level}-${i}`, `${i ? '右' : '左'}侧框横撑 ${level + 1}`, [TUBE, TUBE, railDepth],
    [s * POST_X, y - TUBE / 2, 0], steel, { ...sideTravel(s), category: 'rail', iconKind: 'rail-pair' })));

const frameScrews = rails.map((row, level) =>
  row.flatMap((beamPair, j) => beamPair.map((beam, i) => kit.screw(
    `frame-screw-${level}-${j}-${i}`, columns[i === 0 ? 0 : 2][j], beam, beam.spec.assembledPos, 'x', pair[i]))).reverse());

const plateT = 0.0012;
const plateZ = POST_Z + TUBE_DEPTH / 2 + plateT / 2;
const width = 0.087, drop = 0.080;
const rotation = new THREE.Euler(Math.PI / 2, 0, 0);

function gussetOutline(inward: Sign): [number, number][] {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(width, 0);
  shape.lineTo(width, 0.012);
  shape.bezierCurveTo(0.050, 0.012, 0.021, 0.038, 0.021, drop);
  shape.lineTo(0, drop);
  shape.closePath();
  const points = shape.getPoints(18).slice(0, -1).map(({ x, y }) => new THREE.Vector2(inward * x, y));
  if (THREE.ShapeUtils.isClockWise(points)) points.reverse();
  return points.map(({ x, y }) => [x, y]);
}

const gussets = levels.map((y, level) => pair.map((side, i) => {
  const x = side * W / 2;
  const inward = side === 1 ? -1 : 1;
  const plate = kit.board(
    `gusset-${level}-${i}`, `第 ${level + 1} 层${i ? '右' : '左'}内凹弧形角码`,
    [width, drop, plateT], [x, y - 0.001, plateZ], steel,
    { category: 'rail', iconKind: 'rail-hole', approachOffset: [0, 0, 0.08], explodeOffset: [side * 0.055, -0.04, 0.16] },
    0, undefined, { outline: gussetOutline(inward), rotation, extrusion: plateT });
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
      [0.0063, 0.0063, 0.010], [px, py, face + 0.00085], 'steel', () => {
        const head = new THREE.CylinderGeometry(0.0032, 0.0030, 0.0017, 20);
        const shank = new THREE.CylinderGeometry(0.00175, 0.00175, 0.0085, 16);
        const socket = new THREE.CylinderGeometry(0.0012, 0.0012, 0.00016, 6);
        return [
          { geometry: head, surface: 'steel' },
          { geometry: shank, at: [0, 0.0051, 0], surface: 'metal' },
          { geometry: socket, at: [0, -0.00081, 0], surface: 'socket' },
        ];
      }, {
        category: 'hardware', iconKind: 'screw', material: '深灰钢 · 内六角',
        screwAxis: 'z', assembledRot: [-Math.PI / 2, 0, 0],
        approachOffset: [0, 0, 0.064], explodeOffset: [side * 0.077, 0, 0.17],
        trayGroup: 'gusset-screws', tip: '用内六角扳手把角码贴紧后再收紧。',
      });
  });
  return { plate, fasteners };
}));

const weldW = W - TUBE * 2;
const meshT = 0.004;
const centreBeam = kit.board('mesh-centre-stay', '底层钢网中横撑', [0.014, 0.013, railDepth],
  [0, levels[0] - meshT - 0.0065, 0], steel,
  { category: 'rail', iconKind: 'rail-pair', explodeOffset: [0, -0.07, 0.10], approachOffset: [0, -0.06, 0] });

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
    ...xs.map((x) => solidBox([wire, meshT, vertical], [x, 0, 0])),
    ...zs.map((z) => solidBox([horizontal, 0.0013, wire], [0, (meshT + 0.0013) / 2, z])),
  ];
}
const mesh = kit.shape('bottom-mesh', '整张底层炭黑钢网板', [weldW, meshT + 0.0013, railDepth],
  [0, levels[0] - meshT / 2, 0], steel, shelfGrille, {
    material: '炭黑粉末涂层钢网', iconKind: 'panel',
    explodeOffset: [0, 0.05, 0.26], approachOffset: [0, 0.075, 0],
    tip: '将网板垂直放进下方钢框，让中横撑托住中线。',
  });

const shelves = levels.slice(1).map((y, i) => {
  const crown = i === 2;
  const bevel = 0.0011;
  const w = crown ? W : W - TUBE * 2 - 0.001;
  const d = crown ? D : D - 0.007;
  function notch(inset: number): [number, number][] {
    const x = w / 2 - inset, z = d / 2 - inset;
    const slit = TUBE / 2 + 0.001 + inset, heel = POST_Z - TUBE_DEPTH / 2 - 0.001 - inset;
    return [[-x, -z], [-slit, -z], [-slit, -heel], [slit, -heel], [slit, -z], [x, -z],
      [x, z], [slit, z], [slit, heel], [-slit, heel], [-slit, z], [-x, z]];
  }
  return kit.board(`walnut-${i}`, `深胡桃棕实木${crown ? '顶板' : `层板 ${i + 2}`}`,
    [w, WOOD, d], [0, y + WOOD / 2, 0], 'walnut',
    { material: '深暖胡桃棕实木', explodeOffset: [0, 0.07 + i * 0.065, 0.10], approachOffset: [0, 0.12, 0] },
    bevel, undefined, crown ? undefined : { outline: notch(0), bevel, faceOutline: notch(bevel) });
});

kit.stage('扣上六只调平脚', '六只橡胶垫朝地。压好地脚后，检查中柱和四角一样稳。', '用软垫托住钢架，逐只取下地脚。', '先保持六个地脚的高度一致，再微调找平。', section(feet, 'click-latch'));
kit.stage('立起四角和正中立柱', '辨认左、中、右三对钢柱，前后中柱都对准两跨分界。', '平放钢架，扶住相邻立柱再逐对拆分。', '六根钢柱都应垂直。', ...columns.map((row, i) => section(row, 'snap', 'y', ['左侧两柱', '正中两柱', '右侧两柱'][i])));
kit.stage('合拢四层钢框', '从下至上对齐前后横梁和侧撑，让横梁分别接到外柱与中柱。', '扶住立柱，由上到下取下横梁和侧撑。', '底层中横撑在钢网下方，顶框的上沿用来托住整张顶板。',
  ...rails.map((row, i) => section([...row.flat(), ...returns[i], ...(i === 0 ? [centreBeam] : [])], 'snap', undefined, `合拢第 ${i + 1} 层钢框`)));
kit.stage('锁紧钢框内六角螺丝', '从四角分别起牙，沿四层对称锁紧。', '卸下层板和角码后，托住框架再逐层松开螺丝。', '看见钢框角缝齐平再拧到底。',
  ...frameScrews.map((row, i) => section(row, 'screw', undefined, `锁紧第 ${i + 1} 层横梁`)));
kit.stage('就位并锁紧八枚弧形角码', '凹弧朝向跨内下方。每个角码先贴住正面，再旋紧横梁和立柱各一颗螺钉。', '扶住角码，先退两颗短螺钉，再从正面取下钢片。', '角码贴在四层的正面外角。',
  ...gussets.flatMap((row, i) => [
    section(row.map(({ plate }) => plate), 'snap', undefined, `第 ${i + 1} 层弧形角码`),
    section(row.flatMap(({ fasteners }) => fasteners).reverse(), 'screw', undefined, `锁紧第 ${i + 1} 层角码`),
  ]));
kit.stage('扣入底层钢网板', '托住整张网板，从上方放进钢框，检查底部中横撑贴住网板中线。', '双手托住网板两端，松开卡点后抬出。', '最底层的重量应由钢框与中横撑共同承托。', section(mesh, 'click-latch'));
kit.stage('安放三块深胡桃棕木板', '中间两层木板的缺口对准正中钢柱，最上方整板盖在顶框上。', '先平抬顶板，再托住中间两层按倒序取出。', '让三层饰面朝上，检查木板前缘与框架平齐。', ...shelves.map((shelf) => section(shelf)));

export const fjallboModel = kit.finish({
  id: 'fjallbo', series: 'FJÄLLBO', cnName: '耶伯 搁架单元', articleNumber: '103.392.94',
  category: 'shelf', categoryLabel: '书架与搁架', dimensions: '100 × 36 × 136 cm',
  subtitle: '六柱开放钢架 · 深胡桃棕木板 · 底层钢网',
  materialSummary: '炭黑方钢管 · 八枚内凹弧角码 · 三块深胡桃棕实木板 · 底层钢网',
  difficulty: '适中', estimatedMinutes: 35,
  tagline: '前后中柱分出左右两跨，弧形角码托起三层深胡桃棕木板，底层是一整张钢网。',
  swatchHex: '#6F4B36',
}, [W, H, D]);
