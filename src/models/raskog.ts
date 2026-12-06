import * as THREE from 'three';
import { createPanelGeometry, rectangularOutline } from './lack';
import {
  createHexScrewGroup, createRoundedRectShape, createBeveledBoard, createStudioMaterialPalette, finalizeBuiltPart,
  type StudioMaterialPalette, type StudioSurfaceKey,
} from '../three/materials';
import type {
  BuildInteractionKind, BuildTask, BuiltPartObject, FurnitureModelDefinition, PartSpec, StepSpec, Vec3,
} from '../types/furniture';

type Piece = { geometry: THREE.BufferGeometry; position: Vec3; surface: StudioSurfaceKey };
type PartOptions = { rotation?: Vec3; screwAxis?: PartSpec['screwAxis']; ikeaCode?: string };
type Definition = { spec: PartSpec; build: (palette: StudioMaterialPalette) => BuiltPartObject };
const definitions: Definition[] = [];
const steps: StepSpec[] = [];
const buildTasks: BuildTask[] = [];
const origin: Vec3 = [0, 0, 0];

function piece(geometry: THREE.BufferGeometry, surface: StudioSurfaceKey, position: Vec3 = origin): Piece {
  return { geometry, surface, position };
}

function board(size: Vec3, surface: StudioSurfaceKey, position: Vec3 = origin, bevel = 0.0007): Piece {
  return piece(createBeveledBoard(...size, 0.002, bevel), surface, position);
}

function part(
  id: string, name: string, enName: string, category: PartSpec['category'], size: Vec3, material: string,
  position: Vec3, approach: Vec3, make: (palette: StudioMaterialPalette) => Piece[] | Pick<BuiltPartObject, 'group' | 'meshes' | 'edges'>,
  options: PartOptions = {},
): string {
  const { rotation = origin, screwAxis, ikeaCode } = options;
  const spec: PartSpec = {
    id, name, enName, category, material, ikeaCode, screwAxis,
    dimensions: size.map((value) => Math.round(value * 1000)).join(' × ') + ' mm',
    assembledPos: position, assembledRot: rotation, approachOffset: approach,
    explodeOffset: approach.map((value) => value * 1.32) as Vec3,
    stepIndex: -1, tip: '', disassembleTip: '',
  };
  definitions.push({
    spec,
    build(palette) {
      const output = make(palette);
      if (!Array.isArray(output)) return finalizeBuiltPart(id, output, false, category === 'hardware' && ikeaCode === '#101350');
      const group = new THREE.Group();
      const meshes: THREE.Mesh[] = [];
      const edges: THREE.LineSegments[] = [];
      for (const { geometry, position: offset, surface } of output) {
        const mesh = new THREE.Mesh(geometry, palette[surface].clone());
        mesh.position.set(...offset);
        mesh.castShadow = mesh.receiveShadow = true;
        const edge = new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 36), palette.edge.clone());
        edge.position.copy(mesh.position);
        group.add(mesh, edge);
        meshes.push(mesh);
        edges.push(edge);
      }
      return finalizeBuiltPart(id, { group, meshes, edges }, category !== 'hardware');
    },
  });
  return id;
}

function stage(
  ids: string[], title: string, description: string, undo: string, interaction: BuildInteractionKind,
  cameraPos: Vec3, cameraTarget: Vec3,
) {
  const index = steps.length;
  const specs = ids.map((id) => definitions.find(({ spec }) => spec.id === id)!.spec);
  for (const spec of specs) {
    spec.stepIndex = index;
    spec.tip = description;
    spec.disassembleTip = undo;
  }
  steps.push({
    index, title, disassembleTitle: undo, description, disassembleDescription: undo,
    tip: description, partIds: ids, hardwareSummary: specs[0].name + ' · ' + ids.length + ' 件',
    cameraPos, cameraTarget, usesAllenKey: interaction === 'screw',
  });
  buildTasks.push({
    id: 'build-' + ids[0], label: title, sublabel: description,
    partIds: ids, primaryPartId: ids[0], interaction,
    needsAlignment: interaction === 'snap' || interaction === 'slide-track',
    ...(interaction === 'tap-hammer' ? { tapCount: 3 } : {}),
  });
}

function buildParts() {
  const palette = createStudioMaterialPalette();
  return new Map(definitions.map(({ spec, build }) => [spec.id, build(palette)]));
}

const sides = [-1, 1] as const;

const width = 0.45;
const depth = 0.35;
const height = 0.78;
const tube = .009;
const frameX = .214;
const postZ = .024;
const frameZ = .146;
const railY = .073;
const postStart = railY - tube;
const wheelR = .023;
const view: Vec3 = [1.16, 1.00, 1.66];
const target: Vec3 = [0, 0.39, 0];

// Each continuous tube starts at one basket clamp, curls under the cart,
// crosses its width and rises beside the clamp on the opposite side.
function wheelFrame(end: number) {
  const path = new THREE.CurvePath<THREE.Vector3>();
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, end * z);
  let point = v(-frameX, height, postZ);
  const line = (next: THREE.Vector3) => { path.add(new THREE.LineCurve3(point, next)); point = next; };
  const bend = (control: THREE.Vector3, next: THREE.Vector3) => {
    path.add(new THREE.QuadraticBezierCurve3(point, control, next));
    point = next;
  };
  const r = .039;
  line(v(-frameX, railY + r, postZ));
  bend(v(-frameX, railY, postZ), v(-frameX, railY, postZ + r));
  line(v(-frameX, railY, frameZ - r));
  bend(v(-frameX, railY, frameZ), v(-frameX + r, railY, frameZ));
  line(v(frameX - r, railY, frameZ));
  bend(v(frameX, railY, frameZ), v(frameX, railY, frameZ - r));
  line(v(frameX, railY, postZ + r));
  bend(v(frameX, railY, postZ), v(frameX, railY + r, postZ));
  line(v(frameX, height, postZ));
  const geometry = new THREE.TubeGeometry(path, 210, tube, 16, false);
  return [
    piece(geometry, 'matteWhite'),
    ...sides.map(side => piece(new THREE.CircleGeometry(tube, 16).rotateX(-Math.PI / 2),
      'matteWhite', [side * frameX, height, end * postZ])),
  ];
}

const frames = sides.map((end, i) => part('raskog-frame-' + i, end < 0 ? '后轮弯管架' : '前轮弯管架',
  'Continuous bent steel base frame', 'frame', [2 * (frameX + tube), height - postStart, frameZ - postZ + 2 * tube],
  '暖白粉末涂层钢', origin, [0, 0, end * .16], () => wheelFrame(end)));
for (const frame of frames) stage([frame], '对正底部弯管架', '让轮架横管靠地，立管顶端朝上。', '卸去篮与滚轮后移开管架。', 'snap', view, target);

const casters = sides.flatMap((side, i) => sides.map((end, j) => part('raskog-caster-' + i + '-' + j,
  '浅灰万向轮与转向叉', 'Swivelling caster and fork', 'hardware', [0.024, postStart, wheelR * 2], '浅灰滚轮、镀铬转向叉',
  [side * (frameX - .041), 0, end * frameZ], [0, -0.10, 0], () => [
    piece(new THREE.CylinderGeometry(wheelR, wheelR, 0.015, 24).rotateZ(Math.PI / 2), 'plasticLight', [0, wheelR, end * .006]),
    piece(new THREE.CylinderGeometry(0.014, 0.014, 0.016, 24).rotateZ(Math.PI / 2), 'matteWarmGrey', [0, wheelR, end * .006]),
    piece(new THREE.CylinderGeometry(0.0043, 0.0043, 0.020, 14).rotateZ(Math.PI / 2), 'metal', [0, wheelR, end * .006]),
    ...sides.map((forkSide) => board([0.002, 0.027, 0.014], 'steel', [forkSide * 0.009, 0.0365, end * .005], 0.00035)),
    piece(new THREE.CylinderGeometry(0.009, 0.0095, 0.009, 20), 'steel', [0, 0.053, 0]),
    piece(new THREE.CylinderGeometry(0.005, 0.005, 0.0065, 16), 'metal', [0, 0.06075, 0]),
  ])));
for (const caster of casters) stage([caster], '扣入一只万向轮', '将轮叉上方的短轴插到管端，听到扣合声后再轻拉确认。', '托住车架，垂直退出脚轮卡轴。', 'click-latch', view, [0, .32, 0]);

const basketH = 0.079;
const upperW = 0.410;
const baseW = upperW - .005;
const baseD = depth - .005;
const rimRadius = 0.047;
const basketLevels = [.132, .416, height - basketH];

function basketBand(w: number, d: number, radius: number, wall: number, h: number, y: number): Piece {
  const outside = createRoundedRectShape(w, d, radius);
  const inside = createRoundedRectShape(w - 2 * wall, d - 2 * wall, radius - wall);
  outside.holes.push(new THREE.Path(inside.getPoints(14)));
  const geometry = new THREE.ExtrudeGeometry(outside, { depth: h, bevelEnabled: false, curveSegments: 14 });
  geometry.rotateX(-Math.PI / 2);
  return piece(geometry, 'matteWhite', [0, y, 0]);
}

function perforatedFloor(): Piece {
  const floor = createRoundedRectShape(baseW, baseD, rimRadius);
  for (let x = -8; x <= 8; x++) {
    for (let z = -6; z <= 6; z++) {
      const u = x * 0.021;
      const v = z * 0.021 + (Math.abs(x) % 2 ? 0.008 : 0);
      if (Math.abs(u) > 0.151 && Math.abs(v) > 0.12) continue;
      const hole = new THREE.Path();
      hole.absarc(u, v, 0.0031, 0, Math.PI * 2, true);
      floor.holes.push(hole);
    }
  }
  return piece(new THREE.ExtrudeGeometry(floor, { depth: 0.0017, bevelEnabled: false, curveSegments: 8 })
    .rotateX(-Math.PI / 2), 'matteWhite');
}

function buildBasket(): Piece[] {
  const rim = .0025;
  const curve = createRoundedRectShape(upperW - 2 * rim, depth - 2 * rim, rimRadius);
  const path = new THREE.CurvePath<THREE.Vector3>();
  const points = curve.getPoints(10).map(p => new THREE.Vector3(p.x, basketH - rim, -p.y));
  for (let i = 1; i < points.length; i++) path.add(new THREE.LineCurve3(points[i-1], points[i]));
  const lip = new THREE.TubeGeometry(path, 200, rim, 12, true);
  const clampWidth = .018;
  const clamps = sides.flatMap(side => {
    const clamp = createPanelGeometry(rectangularOutline(clampWidth, .029), basketH - .009, [{
      axis: 'x', side, mouth: [side * clampWidth / 2, 0, 0],
      profile: [[0,.0037],[.014,.0037],[.014,0]],
    }]);
    const sleeve = new THREE.Shape();
    sleeve.absarc(0, 0, tube + .00125, 0, Math.PI * 2, false);
    const opening = new THREE.Path();
    opening.absarc(0, 0, tube + .00015, 0, Math.PI * 2, true);
    sleeve.holes.push(opening);
    const cuff = new THREE.ExtrudeGeometry(sleeve, { depth: basketH - .009, bevelEnabled: false, curveSegments: 12 })
      .rotateX(-Math.PI / 2);
    return [
      piece(clamp, 'matteWhite', [side * (baseW / 2 + clampWidth / 2), basketH / 2, 0]),
      ...sides.map(end => piece(cuff, 'matteWhite', [side * frameX, .0045, end * postZ])),
    ];
  });
  return [
    perforatedFloor(),
    basketBand(baseW, baseD, rimRadius, .002, basketH - rim - .0017, .0017),
    piece(lip, 'matteWhite'), ...clamps,
  ];
}

for (const [i, y] of basketLevels.entries()) {
  const label = ['底层', '可调中层', '顶层'][i];
  const aim: Vec3 = [0, target[1] + (y + basketH / 2 - target[1]) * .22, 0];
  const basket = part('raskog-basket-' + i, label + '圆角钢篮', 'Rounded perforated steel basket',
    'panel', [upperW, basketH, depth], '暖白折边钢板、冲孔篮底',
    [0, y, 0], [0, i === 1 ? 0.065 : 0.12, 0.20], buildBasket);
  stage([basket], '滑入' + label + '钢篮',
    i === 1 ? '从开口将中篮滑入，再对齐所需高度的两侧夹板。' : '沿两侧管架把钢篮送到对应托点，卷边与车架保持平行。',
    '卸下紧固件后，托住两端并沿滑入方向退出。', 'slide-track', view, aim);
  const bolts = sides.map((side, j) => part('raskog-bolt-' + i + '-' + j,
    label + '夹板紧固螺栓', 'Hex socket basket fastener', 'hardware', [.017, .01, .01], '镀锌钢',
    [side * (.225 - .0021), y + basketH / 2, 0], [side * .09, 0, 0],
    ({ metal, socket, edge }) => {
      const fastener = createHexScrewGroup(.012, metal, socket, edge, .0045);
      fastener.meshes.slice(-4).forEach((ring, k) => { ring.position.y = .005 + k * .0023; });
      // The head seats in a spacer bridging the clamp and rolled edge.
      const spacer = new THREE.Shape();
      spacer.absarc(0, 0, .006, 0, 2 * Math.PI, false);
      const hole = new THREE.Path();
      hole.absarc(0, 0, .0037, 0, 2 * Math.PI, true);
      spacer.holes.push(hole);
      const washer = new THREE.Mesh(new THREE.ExtrudeGeometry(spacer, { depth: .0006, bevelEnabled: false })
        .rotateX(-Math.PI / 2), metal.clone());
      washer.position.y = .0018;
      fastener.group.add(washer);
      fastener.meshes.push(washer);
      return fastener;
    }, { rotation: [0, 0, side * Math.PI / 2], screwAxis: 'x' }));
  stage(bolts, '锁紧' + label + '两侧夹板', '左右两端先拧入几圈，篮口平齐后再收紧。', '托住篮体，退出两侧螺栓。', 'screw', view, aim);
}

export const raskogModel: FurnitureModelDefinition = {
  meta: {
    id: 'raskog', series: 'RÅSKOG', cnName: '拉斯克 手推车', articleNumber: '904.431.40',
    subtitle: '暖哑光白 · 三层圆角钢篮', category: 'storage', categoryLabel: '储物',
    dimensions: '45 × 35 × 78 cm', materialSummary: '烤漆钢管、穿孔钢篮、金属轮叉和浅灰脚轮',
    difficulty: '适中', estimatedMinutes: 30, partCount: definitions.filter(({ spec }) => spec.category !== 'hardware').length,
    hardwareCount: definitions.filter(({ spec }) => spec.category === 'hardware').length,
    tagline: '弯钢管围起三个有卷边的金属篮，带轮底座把收纳从厨房推到桌边。',
    swatchHex: '#F3F1EB', floorRingRadius: 0.405, defaultCameraPos: view, defaultCameraTarget: target,
    heroCameraPos: [0.98, 0.93, 1.53], heroCameraTarget: target,
    ikeaUrl: 'https://www.ikea.cn/cn/zh/p/90443140/',
  },
  parts: definitions.map(({ spec }) => spec), steps, buildTasks, buildParts,
};
