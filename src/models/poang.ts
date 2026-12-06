import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  createBeveledBoard,
  createHexScrewGroup,
  createStudioMaterialPalette,
  finalizeBuiltPart,
} from '../three/materials';
import type {
  BuildTask,
  BuiltPartObject,
  FurnitureModelDefinition,
  PartSpec,
  StepSpec,
  Vec3,
} from '../types/furniture';

import { createPanelGeometry, rectangularOutline, type PanelBore } from './lack';

/**
 * Authentic IKEA POÄNG Armchair (292.408.23) — Noboru Nakamura's cantilevered bentwood classic.
 * Dimensions: 680 mm (W) × 820 mm (D) × 1000 mm (H)
 *
 * Authentic structural mechanics:
 * 1. Two cantilevered C-shaped laminated birch side frames (left & right).
 * 2. One lower rear cross stretcher connecting the base runners.
 * 3. One continuous L-shaped bentwood seat-and-back inner frame (seamless curved lumbar bend,
 *    no floating gap!) suspended at 4 bolt points directly between the side frames:
 *    - 2 front bolts through the front vertical leg posts into the front of the seat frame
 *    - 2 rear bolts through the ends of the armrests directly into the sides of the backrest frame
 * 4. One continuous curved seat-and-back cushion following the L-frame contour + top headrest.
 */

const ARM_THICK = 0.034; // X thickness of each outer cantilevered bentwood frame
const INNER_HALF_X = 0.306; // Inner face of side frames (inner span = 612 mm)
const ARM_CENTER_X = INNER_HALF_X + ARM_THICK / 2; // ±0.323 (outer width = 680 mm)

const SEAT_RAIL_THICK = 0.028; // X thickness of each inner L-shaped bentwood side rail
const SEAT_RAIL_X = INNER_HALF_X - SEAT_RAIL_THICK / 2; // ±0.292 (flush against arm frames!)
const SEAT_INNER_SPAN = (INNER_HALF_X - SEAT_RAIL_THICK) * 2; // 0.556 m

// Normalize the sampled silhouette while applying the same scale to the sockets and fasteners.
const PROFILE_SCALE_Y = 1 / 0.980324749;
const PROFILE_SCALE_Z = 0.82 / 0.739678442;
const BOLT_INSET = 0.0021;
const shaftRadius = 0.004;
const boltRadius = 0.0074;
const boreRotation = new THREE.Euler(0, 0, Math.PI / 2);

// Exact structural bolt attachment coordinates in YZ plane (Y = up, Z = forward)
const PT_BASE_REAR = { z: -0.255, y: 0.022 };
const PT_FRONT_MOUNT = { z: 0.348, y: 0.362 };
const PT_BACK_MOUNT = { z: -0.178, y: 0.546 };

// Continuous L-frame centerline landmarks (100% passes through PT_FRONT_MOUNT and PT_BACK_MOUNT)
const SEAT_FRONT = new THREE.Vector2(0.366, 0.365);
const SEAT_CORNER = new THREE.Vector2(-0.088, 0.282);
const BACK_TOP = new THREE.Vector2(-0.336, 0.946);

const SIDE_IDS = ['poang-left', 'poang-right'] as const;
const BASE_RAIL_ID = 'poang-base-rail';
const SEAT_FRAME_ID = 'poang-seat-frame';
const CUSHION_ID = 'poang-cushion';
const HEADREST_ID = 'poang-headrest';

interface BoltDef {
  id: string;
  group: 'base' | 'seat' | 'back';
  side: -1 | 1;
  zh: string;
  ikeaCode: string;
  y: number;
  z: number;
  stepIndex: number;
}

const BOLTS: BoltDef[] = [
  // Step 2: Base rear stretcher bolts (2)
  {
    id: 'poang-bolt-base-l',
    group: 'base',
    side: -1,
    zh: '左底座后横档',
    ikeaCode: '#122604',
    y: PT_BASE_REAR.y,
    z: PT_BASE_REAR.z,
    stepIndex: 2,
  },
  {
    id: 'poang-bolt-base-r',
    group: 'base',
    side: 1,
    zh: '右底座后横档',
    ikeaCode: '#122604',
    y: PT_BASE_REAR.y,
    z: PT_BASE_REAR.z,
    stepIndex: 2,
  },
  // Step 4: Front seat mount bolts (2) + Armrest-to-backrest bolts (2)
  {
    id: 'poang-bolt-front-l',
    group: 'seat',
    side: -1,
    zh: '左前座框连接',
    ikeaCode: '#119046',
    y: PT_FRONT_MOUNT.y,
    z: PT_FRONT_MOUNT.z,
    stepIndex: 4,
  },
  {
    id: 'poang-bolt-front-r',
    group: 'seat',
    side: 1,
    zh: '右前座框连接',
    ikeaCode: '#119046',
    y: PT_FRONT_MOUNT.y,
    z: PT_FRONT_MOUNT.z,
    stepIndex: 4,
  },
  {
    id: 'poang-bolt-back-l',
    group: 'back',
    side: -1,
    zh: '左扶手靠背连接',
    ikeaCode: '#122604',
    y: PT_BACK_MOUNT.y,
    z: PT_BACK_MOUNT.z,
    stepIndex: 4,
  },
  {
    id: 'poang-bolt-back-r',
    group: 'back',
    side: 1,
    zh: '右扶手靠背连接',
    ikeaCode: '#122604',
    y: PT_BACK_MOUNT.y,
    z: PT_BACK_MOUNT.z,
    stepIndex: 4,
  },
];

const BASE_BOLT_IDS = BOLTS.filter((b) => b.group === 'base').map((b) => b.id);
const FRAME_BOLT_IDS = BOLTS.filter((b) => b.group !== 'base').map((b) => b.id);

/**
 * Sample a smooth 2D ribbon polygon of given thickness along an ordered polyline of points.
 * Returns a closed THREE.Shape in the (Z, Y) plane ready to extrude along X.
 */
function createRibbonShape(
  centerPoints: THREE.Vector2[],
  halfWidth: number,
  options: { roundStart?: boolean; roundEnd?: boolean } = {},
): THREE.Shape {
  const n = centerPoints.length;
  const upper: THREE.Vector2[] = [];
  const lower: THREE.Vector2[] = [];

  for (let i = 0; i < n; i++) {
    const prev = centerPoints[Math.max(0, i - 1)];
    const next = centerPoints[Math.min(n - 1, i + 1)];
    const tangent = next.clone().sub(prev).normalize();
    // Normal pointing left of tangent in 2D
    const normal = new THREE.Vector2(-tangent.y, tangent.x);
    upper.push(centerPoints[i].clone().addScaledVector(normal, halfWidth));
    lower.push(centerPoints[i].clone().addScaledVector(normal, -halfWidth));
  }

  const shape = new THREE.Shape();
  shape.moveTo(upper[0].x, upper[0].y);
  for (let i = 1; i < n; i++) {
    shape.lineTo(upper[i].x, upper[i].y);
  }

  if (options.roundEnd) {
    const end = centerPoints[n - 1];
    const dir = end.clone().sub(centerPoints[n - 2]).normalize();
    const angle = Math.atan2(dir.y, dir.x);
    for (let s = 1; s <= 8; s++) {
      const a = angle + Math.PI / 2 - (s / 8) * Math.PI;
      shape.lineTo(end.x + Math.cos(a) * halfWidth, end.y + Math.sin(a) * halfWidth);
    }
  } else {
    shape.lineTo(lower[n - 1].x, lower[n - 1].y);
  }

  for (let i = n - 2; i >= 0; i--) {
    shape.lineTo(lower[i].x, lower[i].y);
  }

  if (options.roundStart) {
    const start = centerPoints[0];
    const dir = centerPoints[1].clone().sub(start).normalize();
    const angle = Math.atan2(dir.y, dir.x);
    for (let s = 1; s <= 8; s++) {
      const a = angle - Math.PI / 2 - (s / 8) * Math.PI;
      shape.lineTo(start.x + Math.cos(a) * halfWidth, start.y + Math.sin(a) * halfWidth);
    }
  }

  shape.closePath();
  return shape;
}

/** Extrude a 2D (Z, Y) profile along X centered at X=0 */
function extrudeYZProfile(
  shape: THREE.Shape,
  widthX: number,
  bevel = 0.0022,
): THREE.BufferGeometry {
  const depth = Math.max(0.003, widthX - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: 24,
  });
  geo.translate(0, 0, -depth / 2);
  // Map shape (x=Z, y=Y, z=X) -> (-z, y, x) so shapeX aligns cleanly to +Z
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/** Build the iconic POÄNG cantilevered C-shaped bentwood armrest side frame */
function createCantileverArmGeometry(outer: -1 | 1): THREE.BufferGeometry {
  // Centerline starts at rear base runner, runs flat along ground, sweeps up the front leg,
  // bends cleanly into the armrest, and terminates neatly at the backrest bolt point.
  const path = new THREE.CurvePath<THREE.Vector2>();
  path.add(new THREE.LineCurve(new THREE.Vector2(-0.325, 0.022), new THREE.Vector2(0.285, 0.022)));
  path.add(
    new THREE.CubicBezierCurve(
      new THREE.Vector2(0.285, 0.022),
      new THREE.Vector2(0.352, 0.022),
      new THREE.Vector2(0.362, 0.068),
      new THREE.Vector2(0.358, 0.145),
    ),
  );
  // Front leg passing squarely through PT_FRONT_MOUNT (0.348, 0.362)
  path.add(
    new THREE.CubicBezierCurve(
      new THREE.Vector2(0.358, 0.145),
      new THREE.Vector2(0.355, 0.255),
      new THREE.Vector2(0.350, 0.355),
      new THREE.Vector2(0.340, 0.435),
    ),
  );
  // Upper front elbow bending cleanly into horizontal armrest
  path.add(
    new THREE.CubicBezierCurve(
      new THREE.Vector2(0.340, 0.435),
      new THREE.Vector2(0.325, 0.535),
      new THREE.Vector2(0.275, 0.568),
      new THREE.Vector2(0.185, 0.564),
    ),
  );
  // Armrest running smoothly back to terminate cleanly on the side of the backrest frame
  path.add(
    new THREE.LineCurve(
      new THREE.Vector2(0.185, 0.564),
      new THREE.Vector2(PT_BACK_MOUNT.z - 0.012, PT_BACK_MOUNT.y - 0.001),
    ),
  );

  const pts = path.getSpacedPoints(72);
  // Half-width = 0.022 m -> 44 mm laminated bentwood depth; bottom runner sits flush at Y = 0.000!
  const shape = createRibbonShape(pts, 0.022, { roundStart: true, roundEnd: true });

  const bores = [PT_BASE_REAR, PT_FRONT_MOUNT, PT_BACK_MOUNT].flatMap(({ y, z }): PanelBore[] => [
    { mouth: [outer * ARM_THICK / 2, y, z], axis: 'x', side: outer, profile: [
      [0, boltRadius + 0.00045], [0.0043, boltRadius + 0.00045],
      [0.0043, shaftRadius], [ARM_THICK, shaftRadius],
    ] },
    { mouth: [-outer * ARM_THICK / 2, y, z], axis: 'x', side: outer === 1 ? -1 : 1, profile: [[0, shaftRadius]] },
  ]);
  return boreRibbon(shape, ARM_THICK, bores);

}

function boreRibbon(shape: THREE.Shape, thickness: number, bores: PanelBore[]) {
  const points = shape.getPoints().slice(0, -1).map(({ x, y }) => new THREE.Vector2(y < 0.0000001 ? 0 : y, x));
  const outline = points.filter((point, index) => index === 0 || point.distanceToSquared(points[index - 1]) > 1e-16);
  if (THREE.ShapeUtils.isClockWise(outline)) outline.reverse();
  return createPanelGeometry(outline.map(({ x, y }) => [x, y]), thickness, bores, { rotation: boreRotation });
}

function boltReceiver(thickness: number, side: -1 | 1, y: number, z: number): PanelBore {
  return { mouth: [side * thickness / 2, y, z], axis: 'x', side,
    profile: [[0, shaftRadius], [0.022, shaftRadius], [0.022, 0]] };
}

/** Build the smooth continuous L-shaped centerline for the seat+back inner frame */
function sampleSeatBackCenterline(segments = 56): THREE.Vector2[] {
  const path = new THREE.CurvePath<THREE.Vector2>();
  // Seat rail: passes squarely through PT_FRONT_MOUNT (0.348, 0.362)
  const preBend = SEAT_CORNER.clone().lerp(SEAT_FRONT, 0.22); // ~ (0.012, 0.300)
  const postBend = SEAT_CORNER.clone().lerp(BACK_TOP, 0.16); // ~ (-0.128, 0.388)

  path.add(new THREE.LineCurve(SEAT_FRONT, preBend));
  // Seamless curved lumbar bend (no gap!)
  path.add(new THREE.QuadraticBezierCurve(preBend, SEAT_CORNER, postBend));
  // Backrest rail: runs straight through PT_BACK_MOUNT (-0.178, 0.546) to BACK_TOP (-0.336, 0.946)
  path.add(new THREE.LineCurve(postBend, BACK_TOP));

  return path.getSpacedPoints(segments);
}

/** Build a continuous curved shell (used for both the taut fabric sling and the continuous cushion) */
function createOffsetCurvePoints(
  basePoints: THREE.Vector2[],
  offsetNormal: number,
  trimStart = 0,
  trimEnd = 0,
): THREE.Vector2[] {
  const startIdx = Math.min(basePoints.length - 3, Math.max(0, trimStart));
  const endIdx = Math.max(startIdx + 2, basePoints.length - 1 - trimEnd);
  const out: THREE.Vector2[] = [];

  for (let i = startIdx; i <= endIdx; i++) {
    const prev = basePoints[Math.max(0, i - 1)];
    const next = basePoints[Math.min(basePoints.length - 1, i + 1)];
    const tangent = next.clone().sub(prev).normalize();
    // Since basePoints runs from FRONT (+Z) to BACK/TOP (-Z, +Y),
    // the upward/forward seating-side normal is (tangent.y, -tangent.x)
    const seatUpNormal = new THREE.Vector2(tangent.y, -tangent.x);
    out.push(basePoints[i].clone().addScaledVector(seatUpNormal, offsetNormal));
  }
  return out;
}

function addSubMesh(
  target: { group: THREE.Group; meshes: THREE.Mesh[]; edges: THREE.LineSegments[] },
  geometry: THREE.BufferGeometry,
  material: THREE.MeshStandardMaterial,
  edgeMaterial?: THREE.LineBasicMaterial,
) {
  const mesh = new THREE.Mesh(geometry, material.clone());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  target.group.add(mesh);
  target.meshes.push(mesh);
  if (edgeMaterial) {
    const lines = new THREE.LineSegments(
      new THREE.EdgesGeometry(geometry, 32),
      edgeMaterial.clone(),
    );
    target.group.add(lines);
    target.edges.push(lines);
  }
}

const parts: PartSpec[] = [
  ...SIDE_IDS.map((id, i): PartSpec => {
    const side = i === 0 ? -1 : 1;
    return {
      id,
      name: i === 0 ? '左悬臂曲木扶手框' : '右悬臂曲木扶手框',
      enName: i === 0 ? 'Left cantilevered bentwood frame' : 'Right cantilevered bentwood frame',
      category: 'frame',
      dimensions: '820 × 580 × 34 mm',
      material: '浅桦木层压曲木',
      stepIndex: i === 0 ? 0 : 1,
      assembledPos: [side * ARM_CENTER_X, 0, 0],
      assembledRot: [0, 0, 0],
      explodeOffset: [side * 0.24, 0, 0],
      approachOffset: [side * 0.17, 0, 0],
      buildRotationSteps: 2,
      buildRotateAxis: 'y',
      iconKind: 'leg',
      tip: '贴地长直脚朝后、弧形前腿朝前；三个沉孔分别对应底座横档、前座框和靠背中段。',
      disassembleTip: '松完 6 颗侧螺丝后水平向外轻抽侧框，避免刮花曲木清漆表面。',
    };
  }),
  {
    id: BASE_RAIL_ID,
    name: '底座后连接横档',
    enName: 'Rear base stretcher rail',
    category: 'rail',
    dimensions: '612 × 42 × 28 mm',
    material: '实心桦木',
    stepIndex: 1,
    assembledPos: [0, PT_BASE_REAR.y, PT_BASE_REAR.z],
    assembledRot: [0, 0, 0],
    explodeOffset: [0, -0.06, -0.18],
    approachOffset: [0, 0.06, -0.12],
    buildRotationSteps: 2,
    buildRotateAxis: 'y',
    iconKind: 'rail-pair',
    tip: '贴地固定在左右底座后端之间，让两片悬臂曲木底脚保持平行稳定。',
    disassembleTip: '拧松底座左右两颗 #122604 螺丝即可取下，平装极省空间。',
  },
  {
    id: SEAT_FRAME_ID,
    name: '一体式 L 形曲木椅架',
    enName: 'Continuous bentwood seat & back frame',
    category: 'frame',
    dimensions: '612 × 720 × 680 mm',
    material: '浅桦木曲木 · 高强承托帆布',
    stepIndex: 3,
    assembledPos: [0, 0, 0],
    assembledRot: [0, 0, 0],
    explodeOffset: [0, 0.16, 0.08],
    approachOffset: [0, 0.14, 0.06],
    buildRotationSteps: 1,
    buildRotateAxis: 'y',
    iconKind: 'armchair',
    tip: '坐面与靠背由连续弯曲的一体 L 形木框相连，前端对齐前柱孔、靠背侧边对齐扶手末端孔。',
    disassembleTip: '卸下前柱与扶手末端的 4 颗侧螺丝后，双手托住坐面向上平稳取出整副椅架。',
  },
  ...BOLTS.map((b): PartSpec => ({
    id: b.id,
    name: `${b.zh}螺栓`,
    enName: 'Bentwood frame hex bolt',
    ikeaCode: b.ikeaCode,
    category: 'hardware',
    dimensions: 'M6 × 52 mm',
    material: '哑光镀锌钢',
    stepIndex: b.stepIndex,
    assembledPos: [b.side * (ARM_CENTER_X + ARM_THICK / 2 - BOLT_INSET), b.y, b.z],
    assembledRot: [0, 0, b.side * Math.PI / 2],
    explodeOffset: [b.side * 0.36, b.group === 'base' ? -0.06 : 0.04, 0],
    approachOffset: [b.side * 0.1, 0, 0],
    screwAxis: 'x',
    trayGroup: b.group === 'base' ? 'poang-base-bolts' : 'poang-frame-bolts',
    iconKind: 'screw',
    tip: '全部 6 颗螺栓先带丝八分紧，待整椅放平贴地后再用 #100001 内六角扳手对称锁牢。',
    disassembleTip: '用 4mm 内六角扳手先卸下扶手与前柱 4 颗椅架螺栓，再松底座 2 颗。',
  })),
  {
    id: CUSHION_ID,
    name: '连体燕麦白坐背软垫',
    enName: 'Continuous seat & back cushion',
    category: 'panel',
    dimensions: '550 × 1260 × 52 mm',
    material: '燕麦白织物 · 高回弹泡棉',
    stepIndex: 5,
    assembledPos: [0, 0, 0],
    assembledRot: [0, 0, 0],
    explodeOffset: [0, 0.18, 0.24],
    approachOffset: [0, 0.12, 0.14],
    iconKind: 'panel',
    tip: '连体软垫沿 L 形椅架转角自然折弯贴合，背面粘扣与顶部套袋可防止坐垫下滑。',
    disassembleTip: '直接从前缘掀起整张连体软垫即可拆洗或收纳，无需工具。',
  },
  {
    id: HEADREST_ID,
    name: '顶部舒压头枕',
    enName: 'Upper headrest cushion',
    category: 'panel',
    dimensions: '490 × 150 × 58 mm',
    material: '燕麦白织物 · 柔软填充',
    stepIndex: 5,
    assembledPos: [0, 0, 0],
    assembledRot: [0, 0, 0],
    explodeOffset: [0, 0.22, 0.34],
    approachOffset: [0, 0.15, 0.22],
    iconKind: 'panel',
    tip: '居中贴合在靠背上沿，为颈部提供轻微前托角度。',
    disassembleTip: '最先取下头枕单独收纳，避免重压变形。',
  },
];

const DEFAULT_CAM: Vec3 = [1.76, 1.18, 1.96];
const DEFAULT_TARGET: Vec3 = [0, 0.42, 0];

const steps: StepSpec[] = [
  {
    index: 0,
    title: '摆放左悬臂曲木扶手框',
    disassembleTitle: '收起左悬臂曲木框',
    description: '将左侧 C 形层压曲木侧框置于软垫上，贴地长脚朝后、弧形前柱朝前。',
    disassembleDescription: '卸下底座后横档后，用软布包裹曲木弯角收纳。',
    tip: '确认三个沉孔开口朝向外侧，螺帽可完全沉入木面。',
    partIds: [SIDE_IDS[0]],
    hardwareSummary: '左曲木侧框 × 1',
    cameraPos: [-1.42, 0.96, 1.54],
    cameraTarget: [-0.08, 0.38, 0.02],
  },
  {
    index: 1,
    title: '架上底座后横档与右曲木框',
    disassembleTitle: '分离右曲木框与底座横档',
    description: '将底座后横档抵在左底座后端，再对齐右侧 C 形曲木侧框形成对称悬臂底座。',
    disassembleDescription: '拧出底座螺丝后，平稳取下右曲木侧框与后横档。',
    tip: '此时暂不彻底锁死，保留轻微弹性方便下一阶段卡入一体式椅架。',
    partIds: [BASE_RAIL_ID, SIDE_IDS[1]],
    hardwareSummary: '后横档 × 1 · 右曲木侧框 × 1',
    cameraPos: [1.46, 0.88, 1.48],
    cameraTarget: [0, 0.26, -0.04],
  },
  {
    index: 2,
    title: '预紧底座 2 颗后横档螺栓',
    disassembleTitle: '松开底座 2 颗后横档螺栓',
    description: '从左右底座后端外侧拧入 2 颗 #122604 螺栓，把两片悬臂曲木底座连成一体。',
    disassembleDescription: '用 4mm 内六角扳手逆时针卸下底座后方 2 颗螺栓。',
    tip: '先拧至八分紧即可，留出微调余量。',
    partIds: BASE_BOLT_IDS,
    hardwareSummary: '2× 螺栓 #122604 · #100001 扳手',
    cameraPos: [1.26, 0.46, -1.28],
    cameraTarget: [0, 0.14, -0.2],
    usesAllenKey: true,
  },
  {
    index: 3,
    title: '嵌入一体式 L 形曲木椅架',
    disassembleTitle: '抬出一体式 L 形曲木椅架',
    description: '将连续弯曲的 L 形座椅与靠背一体木架放入两片扶手框之间，使前座端对齐前柱孔、靠背侧边紧贴扶手末端孔。',
    disassembleDescription: '4 颗椅架侧螺丝卸下后，双手托住坐面向上平稳取出整副椅架。',
    tip: '坐面与靠背是一体弯折结构，四个悬挂螺栓点就是 POÄNG 弹力悬臂的核心受力点。',
    partIds: [SEAT_FRAME_ID],
    hardwareSummary: '一体式 L 形曲木椅架 × 1',
    cameraPos: [1.58, 0.96, 1.46],
    cameraTarget: [0, 0.48, 0.02],
  },
  {
    index: 4,
    title: '锁紧前柱与扶手末端 4 颗核心螺栓',
    disassembleTitle: '拧松前柱与扶手末端 4 颗核心螺栓',
    description: '先从前立柱外侧拧入 2 颗 #119046 螺栓锁住坐面前缘，再从扶手末端外侧拧入 2 颗 #122604 螺栓锁牢靠背侧边，最后复紧全部 6 颗螺栓。',
    disassembleDescription: '搬家拆解时最先松开扶手末端和前柱这 4 颗螺栓，即可把整副椅架与外框一分为三平放装车。',
    tip: '把椅子摆正贴地再逐颗对称复紧，曲木悬臂弹感最均衡。',
    partIds: FRAME_BOLT_IDS,
    hardwareSummary: '2× #119046 + 2× #122604 · #100001 扳手',
    cameraPos: [1.62, 0.82, 0.98],
    cameraTarget: [0, 0.46, 0.04],
    usesAllenKey: true,
  },
  {
    index: 5,
    title: '铺上连体燕麦白软垫与头枕',
    disassembleTitle: '最先取下头枕与连体软垫',
    description: '顺着 L 形椅架的连续弧度铺好连体坐背软垫，最后把头枕居中贴在靠背顶端，完成！',
    disassembleDescription: '直接揭下头枕与连体软垫收纳，零工具即可开始拆架。',
    tip: '把软垫腰部折角压贴在曲木弧面上，坐感最服帖。',
    partIds: [CUSHION_ID, HEADREST_ID],
    hardwareSummary: '连体软垫 × 1 · 头枕 × 1',
    cameraPos: DEFAULT_CAM,
    cameraTarget: DEFAULT_TARGET,
  },
];

const buildTasks: BuildTask[] = [
  {
    id: 'poang-left-task', interaction: 'snap',
    label: '左悬臂曲木框',
    sublabel: '层压桦木 · 1件',
    partIds: [SIDE_IDS[0]],
    primaryPartId: SIDE_IDS[0],
    needsAlignment: true,
  },
  {
    id: 'poang-base-rail-task', interaction: 'snap',
    label: '底座后连接横档',
    sublabel: '实心桦木 · 1件',
    partIds: [BASE_RAIL_ID],
    primaryPartId: BASE_RAIL_ID,
    needsAlignment: true,
  },
  {
    id: 'poang-right-task', interaction: 'snap',
    label: '右悬臂曲木框',
    sublabel: '镜像对齐 · 1件',
    partIds: [SIDE_IDS[1]],
    primaryPartId: SIDE_IDS[1],
    needsAlignment: true,
  },
  {
    id: 'poang-base-bolts-task', interaction: 'screw',
    label: '底座后横档螺栓',
    sublabel: '#122604 · 2颗',
    partIds: BASE_BOLT_IDS,
    primaryPartId: BASE_BOLT_IDS[1],
    needsAlignment: false,
    hardwareHint: '长按拧紧底座两颗螺栓',
  },
  {
    id: 'poang-seat-frame-task', interaction: 'snap',
    label: '一体式 L 形曲木椅架',
    sublabel: '坐背连体 · 1套',
    partIds: [SEAT_FRAME_ID],
    primaryPartId: SEAT_FRAME_ID,
    needsAlignment: true,
  },
  {
    id: 'poang-frame-bolts-task', interaction: 'screw',
    label: '前柱与扶手核心螺栓',
    sublabel: '#119046 / #122604 · 4颗',
    partIds: FRAME_BOLT_IDS,
    primaryPartId: FRAME_BOLT_IDS[3],
    needsAlignment: false,
    hardwareHint: '长按锁牢悬臂四点受力螺栓',
  },
  {
    id: 'poang-cushion-task', interaction: 'click-latch',
    label: '连体燕麦白软垫',
    sublabel: '沿弧面贴合 · 1件',
    partIds: [CUSHION_ID],
    primaryPartId: CUSHION_ID,
    needsAlignment: false,
  },
  {
    id: 'poang-headrest-task', interaction: 'click-latch',
    label: '顶部舒压头枕',
    sublabel: '居顶贴合 · 1件',
    partIds: [HEADREST_ID],
    primaryPartId: HEADREST_ID,
    needsAlignment: false,
  },
];

function buildParts(): Map<string, BuiltPartObject> {
  const palette = createStudioMaterialPalette();
  const result = new Map<string, BuiltPartObject>();

  // 1. Left & right cantilevered bentwood side frames
  for (const [index, id] of SIDE_IDS.entries()) {
    const built = { group: new THREE.Group(), meshes: [] as THREE.Mesh[], edges: [] as THREE.LineSegments[] };
    addSubMesh(built, createCantileverArmGeometry(index === 0 ? -1 : 1), palette.birch, palette.edge);
    result.set(id, finalizeBuiltPart(id, built, true));
  }

  // 2. Lower rear cross stretcher rail
  {
    const built = { group: new THREE.Group(), meshes: [] as THREE.Mesh[], edges: [] as THREE.LineSegments[] };
    const width = INNER_HALF_X * 2;
    const railGeo = createPanelGeometry(rectangularOutline(width, 0.028), 0.036, [
      boltReceiver(width, -1, 0, 0), boltReceiver(width, 1, 0, 0),
    ]);
    addSubMesh(built, railGeo, palette.birch, palette.edge);
    result.set(BASE_RAIL_ID, finalizeBuiltPart(BASE_RAIL_ID, built, true));
  }

  // 3. Continuous L-shaped bentwood seat & back frame (ZERO lumbar gap!)
  const lCenter = sampleSeatBackCenterline(64);
  {
    const built = { group: new THREE.Group(), meshes: [] as THREE.Mesh[], edges: [] as THREE.LineSegments[] };
    const lRailShape = createRibbonShape(lCenter, 0.019, { roundStart: true, roundEnd: true });
    // Left & right continuous curved inner wood rails flush against the side frames
    for (const sign of [-1, 1] as const) {
      const sideGeo = boreRibbon(lRailShape, SEAT_RAIL_THICK, [PT_FRONT_MOUNT, PT_BACK_MOUNT]
        .map(({ y, z }) => boltReceiver(SEAT_RAIL_THICK, sign, y, z)));
      sideGeo.translate(sign * SEAT_RAIL_X, 0, 0);
      addSubMesh(built, sideGeo, palette.birchLight, palette.edge);
    }

    // Structural horizontal birch cross-rails joining the left & right L-rails
    const crossSpots = [
      lCenter[2], // Front under-knee cross rail
      lCenter[Math.floor(lCenter.length * 0.44)], // Lumbar curve cross rail
      lCenter[Math.floor(lCenter.length * 0.72)], // Mid-back cross rail (aligned with armrest height)
      lCenter[lCenter.length - 3], // Top headrest cross rail
    ];
    for (const pt of crossSpots) {
      const bar = createBeveledBoard(SEAT_INNER_SPAN, 0.024, 0.026, 0.003, 0.0016);
      bar.translate(0, pt.y, pt.x);
      addSubMesh(built, bar, palette.birch, palette.edge);
    }

    // Continuous taut supporting sling fabric spanning the L-shaped frame smoothly
    const slingPts = createOffsetCurvePoints(lCenter, 0.011, 2, 2);
    const slingShape = createRibbonShape(slingPts, 0.0045, { roundStart: false, roundEnd: false });
    const slingGeo = extrudeYZProfile(slingShape, SEAT_INNER_SPAN, 0.0008);
    addSubMesh(built, slingGeo, palette.matteWarmGrey, palette.edge);

    result.set(SEAT_FRAME_ID, finalizeBuiltPart(SEAT_FRAME_ID, built, true));
  }

  // 4. Six hex socket structural bolts (#122604 & #119046)
  for (const b of BOLTS) {
    result.set(
      b.id,
      finalizeBuiltPart(
        b.id,
        createHexScrewGroup(0.05, palette.metal, palette.socket, palette.edge, boltRadius),
        false,
      ),
    );
  }

  // 5. Continuous curved oat-white seat & back cushion seamlessly hugging the L-frame
  {
    const built = { group: new THREE.Group(), meshes: [] as THREE.Mesh[], edges: [] as THREE.LineSegments[] };
    const cushionCenter = createOffsetCurvePoints(lCenter, 0.051, 1, 1);
    const cushionShape = createRibbonShape(cushionCenter, 0.025, {
      roundStart: true,
      roundEnd: true,
    });
    const cushionGeo = extrudeYZProfile(cushionShape, SEAT_INNER_SPAN - 0.006, 0.008);
    addSubMesh(built, cushionGeo, palette.linen);

    // Subtle quilted lumbar crease groove line on the cushion surface
    const lumbarIdx = Math.floor(cushionCenter.length * 0.44);
    const lumbarPt = cushionCenter[lumbarIdx];
    const weltGeo = new THREE.CylinderGeometry(0.0028, 0.0028, SEAT_INNER_SPAN - 0.018, 10);
    weltGeo.rotateZ(Math.PI / 2);
    weltGeo.translate(0, lumbarPt.y + 0.012, lumbarPt.x + 0.014);
    addSubMesh(built, weltGeo, palette.matteWarmGrey);

    result.set(CUSHION_ID, finalizeBuiltPart(CUSHION_ID, built, false));
  }

  // 6. Upper headrest pillow resting neatly along the top backrest incline
  {
    const built = { group: new THREE.Group(), meshes: [] as THREE.Mesh[], edges: [] as THREE.LineSegments[] };
    const backDir = BACK_TOP.clone().sub(lCenter[Math.floor(lCenter.length * 0.65)]).normalize();
    const backPitch = Math.atan2(backDir.y, -backDir.x);
    const topAnchor = createOffsetCurvePoints(lCenter, 0.114, lCenter.length - 10, 4);
    const centerPt = topAnchor[Math.floor(topAnchor.length / 2)];

    const pillowGeo = new RoundedBoxGeometry(0.485, 0.058, 0.145, 5, 0.024);
    // Align Z axis of pillow along backrest tangent
    pillowGeo.rotateX(backPitch);
    pillowGeo.translate(0, centerPt.y, centerPt.x);
    addSubMesh(built, pillowGeo, palette.linen);

    result.set(HEADREST_ID, finalizeBuiltPart(HEADREST_ID, built, false));
  }

  for (const def of parts) {
    const { group } = result.get(def.id)!;
    group.scale.set(def.screwAxis === 'x' ? PROFILE_SCALE_Y : 1,
      def.screwAxis === 'x' ? 1 : PROFILE_SCALE_Y, PROFILE_SCALE_Z);
  }
  return result;
}

export const poangModel: FurnitureModelDefinition = {
  meta: {
    id: 'poang',
    series: 'POÄNG',
    cnName: '波昂 扶手椅',
    subtitle: '悬臂曲木 · 连体 L 形椅架',
    articleNumber: '292.408.23',
    category: 'chair',
    categoryLabel: '扶手椅',
    dimensions: '68 × 82 × 100 cm',
    materialSummary: '浅桦木层压曲木 · 一体 L 形椅架 · 连体燕麦白软垫',
    difficulty: '适中',
    estimatedMinutes: 25,
    partCount: 6,
    hardwareCount: 6,
    tagline: '两片 C 形悬臂曲木在四处螺栓点悬吊一体式 L 形椅架，坐感轻弹服帖。',
    swatchHex: '#EDE0CB',
    floorRingRadius: 0.62,
    defaultCameraPos: DEFAULT_CAM,
    defaultCameraTarget: DEFAULT_TARGET,
    heroCameraPos: [1.44, 1.04, 1.82],
    heroCameraTarget: [0, 0.46, 0.02],
  },
  parts: parts.map((part) => ({
    ...part,
    assembledPos: [part.assembledPos[0], part.assembledPos[1] * PROFILE_SCALE_Y, part.assembledPos[2] * PROFILE_SCALE_Z],
  })),
  steps,
  buildTasks,
  buildParts,
};
