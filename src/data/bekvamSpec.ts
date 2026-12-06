import type { BuildTask } from '../types/furniture';
export type { BuildTask } from '../types/furniture';

export type PartCategory = 'frame' | 'rail' | 'step' | 'hardware';

export type Vec3 = [number, number, number];

export interface PartSpec {
  id: string;
  name: string;
  enName: string;
  ikeaCode?: string;
  category: PartCategory;
  dimensions: string;
  material: string;
  tip: string;
  disassembleTip: string;
  stepIndex: number; // 0..7 assembly step index
  /** Assembly target position in meters */
  assembledPos: Vec3;
  /** Assembly target rotation in radians */
  assembledRot: Vec3;
  /** Explosion offset vector (meters) at explode=1 */
  explodeOffset: Vec3;
  /** Direction vector from which the part flies in during guided assembly */
  approachOffset: Vec3;
  /** Whether this part spins while tightening (screws/bolts) */
  screwAxis?: 'x' | 'y' | 'z';
  /** For interactive Build mode: whether the part starts rotated wrong and needs user alignment */
  buildRotationSteps?: number; // 0..3 quarter-turns off initially
  buildRotateAxis?: 'x' | 'y' | 'z';
  /** Short grouping label for Build mode tray */
  trayGroup?: string;
}

export interface StepSpec {
  index: number;
  title: string;
  disassembleTitle: string;
  description: string;
  disassembleDescription: string;
  tip: string;
  partIds: string[];
  hardwareSummary: string;
  /** Preferred camera position & target for this step */
  cameraPos: Vec3;
  cameraTarget: Vec3;
  /** Whether to show animated Allen key on hardware in this step */
  usesAllenKey?: boolean;
}

/**
 * Exact geometric constants for IKEA BEKVÄM (601.788.87) Step Stool
 * Overall: 430 mm (W) × 390 mm (D) × 500 mm (H)
 */
export const STOOL_METRICS = {
  width: 0.43,
  depth: 0.39,
  height: 0.5,
  frameX: 0.183, // Center X of each side frame (outer ±0.195, inner ±0.171)
  frameThickness: 0.024,
  innerSpan: 0.342, // Exact distance between inner faces of left & right side frames
  legTopY: 0.478, // Bottom of top step
  topStepThickness: 0.022,
  lowerStepY: 0.264, // Center Y of lower step
  lowerStepThickness: 0.022,
};

/** Helper: Z coordinate along rear leg center at height y */
export function rearLegZ(y: number): number {
  return -0.165 + (y / STOOL_METRICS.legTopY) * 0.035;
}

/** Helper: Z coordinate along front leg center at height y */
export function frontLegZ(y: number): number {
  return 0.205 - (y / STOOL_METRICS.legTopY) * 0.165;
}

const Y_LOWER_REAR = 0.145;
const Z_LOWER_REAR = rearLegZ(Y_LOWER_REAR); // -0.1544

const Y_MID_FRONT = 0.235;
const Z_MID_FRONT = frontLegZ(Y_MID_FRONT); // +0.1239

const Y_TOP_RAIL = 0.458;
const Z_TOP_REAR = rearLegZ(Y_TOP_RAIL); // -0.1315
const Z_TOP_FRONT = frontLegZ(Y_TOP_RAIL); // +0.0469

const Y_DOWEL = 0.264;
const Z_DOWEL = frontLegZ(Y_DOWEL); // +0.1139

export const RAIL_COORDS = {
  lowerRear: { y: Y_LOWER_REAR, z: Z_LOWER_REAR },
  midFront: { y: Y_MID_FRONT, z: Z_MID_FRONT },
  topRear: { y: Y_TOP_RAIL, z: Z_TOP_REAR },
  topFront: { y: Y_TOP_RAIL, z: Z_TOP_FRONT },
  dowel: { y: Y_DOWEL, z: Z_DOWEL },
};

export const PARTS: PartSpec[] = [
  // 1. Left Side Frame
  {
    id: 'side-frame-left',
    name: '左侧主框',
    enName: 'Left Side Frame',
    category: 'frame',
    dimensions: '390 × 478 × 24 mm',
    material: '实心桦木',
    tip: '斜腿朝前（踏步方向），接近垂直的直腿朝后。外侧 4 处沉孔面朝外。',
    disassembleTip: '最后再平放拆离左侧框，避免悬空拉扯木销孔。',
    stepIndex: 0,
    assembledPos: [-STOOL_METRICS.frameX, 0, 0],
    assembledRot: [0, 0, 0],
    explodeOffset: [-0.15, 0, 0],
    approachOffset: [-0.18, 0.04, 0],
    buildRotationSteps: 2,
    buildRotateAxis: 'y',
    trayGroup: '侧框',
  },

  // 2. Four Cross Rails
  {
    id: 'lower-rear-rail',
    name: '下后稳定横档',
    enName: 'Lower Rear Rail',
    category: 'rail',
    dimensions: '342 × 42 × 20 mm',
    material: '实心桦木 · 含安全标贴',
    tip: '带宜家安全警示贴纸的一面朝内侧，外观更整洁。',
    disassembleTip: '拧松左右两侧最下方的长螺丝即可抽出。',
    stepIndex: 1,
    assembledPos: [0, Y_LOWER_REAR, Z_LOWER_REAR],
    assembledRot: [0, 0, 0],
    explodeOffset: [0, -0.04, -0.14],
    approachOffset: [0.16, 0, -0.04],
    buildRotationSteps: 2,
    buildRotateAxis: 'y',
    trayGroup: '横档',
  },
  {
    id: 'mid-front-rail',
    name: '中前承重横梁',
    enName: 'Mid Step Support Rail',
    category: 'rail',
    dimensions: '342 × 36 × 22 mm',
    material: '实心桦木 · 含中心通孔',
    tip: '正中预留竖向通孔，用于从底部穿入螺栓锁紧下层踏板。',
    disassembleTip: '需先拆下底部锁紧下层踏板的螺栓，再拆此横梁。',
    stepIndex: 1,
    assembledPos: [0, Y_MID_FRONT, Z_MID_FRONT],
    assembledRot: [0, 0, 0],
    explodeOffset: [0, -0.02, 0.13],
    approachOffset: [0.16, 0, 0.04],
    buildRotationSteps: 1,
    buildRotateAxis: 'x',
    trayGroup: '横档',
  },
  {
    id: 'top-rear-rail',
    name: '顶部后横梁',
    enName: 'Top Rear Rail',
    category: 'rail',
    dimensions: '342 × 40 × 22 mm',
    material: '实心桦木 · 含中心通孔',
    tip: '与顶部前横梁同高，中心孔用于向上锁紧顶层踏板。',
    disassembleTip: '先松开向上锁顶板的螺栓，再拆两侧长螺丝。',
    stepIndex: 1,
    assembledPos: [0, Y_TOP_RAIL, Z_TOP_REAR],
    assembledRot: [0, 0, 0],
    explodeOffset: [0, 0.06, -0.12],
    approachOffset: [0.16, 0.03, -0.04],
    buildRotationSteps: 0,
    buildRotateAxis: 'y',
    trayGroup: '横档',
  },
  {
    id: 'top-front-rail',
    name: '顶部前横梁',
    enName: 'Top Front Rail',
    category: 'rail',
    dimensions: '342 × 40 × 22 mm',
    material: '实心桦木 · 含中心通孔',
    tip: '与顶板前侧预埋螺母孔一一对应，先半拧紧方便最后校准。',
    disassembleTip: '拆解时与顶部后横梁一起从左侧框取下。',
    stepIndex: 1,
    assembledPos: [0, Y_TOP_RAIL, Z_TOP_FRONT],
    assembledRot: [0, 0, 0],
    explodeOffset: [0, 0.06, 0.09],
    approachOffset: [0.16, 0.03, 0.04],
    buildRotationSteps: 0,
    buildRotateAxis: 'y',
    trayGroup: '横档',
  },

  // Left 4 Long Screws (#105251)
  {
    id: 'screw-l-1',
    name: '长内六角螺丝（左·下后）',
    enName: 'Hex Socket Screw',
    ikeaCode: '#105251',
    category: 'hardware',
    dimensions: 'M6 × 50 mm',
    material: '哑光镀锌钢',
    tip: '先拧至八分紧，待整凳立起调平后再彻底锁紧。',
    disassembleTip: '使用 #100092 4mm 内六角扳手逆时针旋出。',
    stepIndex: 1,
    assembledPos: [-0.1929, Y_LOWER_REAR, Z_LOWER_REAR],
    assembledRot: [0, 0, -Math.PI / 2],
    explodeOffset: [-0.24, -0.04, -0.14],
    approachOffset: [-0.11, 0, 0],
    screwAxis: 'x',
    trayGroup: '左侧螺丝',
  },
  {
    id: 'screw-l-2',
    name: '长内六角螺丝（左·中前）',
    enName: 'Hex Socket Screw',
    ikeaCode: '#105251',
    category: 'hardware',
    dimensions: 'M6 × 50 mm',
    material: '哑光镀锌钢',
    tip: '穿过左侧前斜腿沉孔，咬合中前承重横梁端头。',
    disassembleTip: '逆时针旋出，注意保管避免滚落。',
    stepIndex: 1,
    assembledPos: [-0.1929, Y_MID_FRONT, Z_MID_FRONT],
    assembledRot: [0, 0, -Math.PI / 2],
    explodeOffset: [-0.24, -0.02, 0.13],
    approachOffset: [-0.11, 0, 0],
    screwAxis: 'x',
    trayGroup: '左侧螺丝',
  },
  {
    id: 'screw-l-3',
    name: '长内六角螺丝（左·顶后）',
    enName: 'Hex Socket Screw',
    ikeaCode: '#105251',
    category: 'hardware',
    dimensions: 'M6 × 50 mm',
    material: '哑光镀锌钢',
    tip: '固定左侧框与顶部后横梁，保持框体方正。',
    disassembleTip: '逆时针旋出即可松开顶部后横梁。',
    stepIndex: 1,
    assembledPos: [-0.1929, Y_TOP_RAIL, Z_TOP_REAR],
    assembledRot: [0, 0, -Math.PI / 2],
    explodeOffset: [-0.24, 0.06, -0.12],
    approachOffset: [-0.11, 0, 0],
    screwAxis: 'x',
    trayGroup: '左侧螺丝',
  },
  {
    id: 'screw-l-4',
    name: '长内六角螺丝（左·顶前）',
    enName: 'Hex Socket Screw',
    ikeaCode: '#105251',
    category: 'hardware',
    dimensions: 'M6 × 50 mm',
    material: '哑光镀锌钢',
    tip: '固定左侧框与顶部前横梁。',
    disassembleTip: '逆时针旋出即可松开顶部前横梁。',
    stepIndex: 1,
    assembledPos: [-0.1929, Y_TOP_RAIL, Z_TOP_FRONT],
    assembledRot: [0, 0, -Math.PI / 2],
    explodeOffset: [-0.24, 0.06, 0.09],
    approachOffset: [-0.11, 0, 0],
    screwAxis: 'x',
    trayGroup: '左侧螺丝',
  },

  // 3. Wooden Dowels (#101350)
  {
    id: 'dowel-left',
    name: '实木定位木销（左）',
    enName: 'Wooden Dowel',
    ikeaCode: '#101350',
    category: 'hardware',
    dimensions: 'Ø8 × 30 mm',
    material: '实心桦木',
    tip: '轻轻压入下层踏板左侧孔位约一半深度，切勿用铁锤硬砸。',
    disassembleTip: '木销靠摩擦定位，拔出时水平轻晃勿掰断。',
    stepIndex: 2,
    assembledPos: [-0.171, Y_DOWEL, Z_DOWEL],
    assembledRot: [0, 0, Math.PI / 2],
    explodeOffset: [-0.16, 0.01, 0.19],
    approachOffset: [-0.08, 0, 0],
    trayGroup: '木销',
  },
  {
    id: 'dowel-right',
    name: '实木定位木销（右）',
    enName: 'Wooden Dowel',
    ikeaCode: '#101350',
    category: 'hardware',
    dimensions: 'Ø8 × 30 mm',
    material: '实心桦木',
    tip: '插在下层踏板右侧，合拢右侧框时起到精准定位与抗剪作用。',
    disassembleTip: '拆下右侧框时它可能留在踏板或侧框一端，收进零件袋即可。',
    stepIndex: 2,
    assembledPos: [0.171, Y_DOWEL, Z_DOWEL],
    assembledRot: [0, 0, Math.PI / 2],
    explodeOffset: [0.16, 0.01, 0.19],
    approachOffset: [0.08, 0, 0],
    trayGroup: '木销',
  },

  // 4. Lower Step
  {
    id: 'lower-step',
    name: '下层踏板',
    enName: 'Lower Step Tread',
    category: 'step',
    dimensions: '342 × 148 × 22 mm',
    material: '实心桦木 · 圆角打磨',
    tip: '底部带预埋螺孔，需朝下对准中前承重横梁；圆润大倒角朝向前方。',
    disassembleTip: '松开底部的 #105111 螺栓后，待拆离右侧框即可水平取出。',
    stepIndex: 3,
    assembledPos: [0, STOOL_METRICS.lowerStepY, 0.132],
    assembledRot: [0, 0, 0],
    explodeOffset: [0, 0.01, 0.2],
    approachOffset: [0, 0.12, 0.16],
    buildRotationSteps: 2,
    buildRotateAxis: 'z',
    trayGroup: '踏板',
  },

  // 5. Right Side Frame
  {
    id: 'side-frame-right',
    name: '右侧主框',
    enName: 'Right Side Frame',
    category: 'frame',
    dimensions: '390 × 478 × 24 mm',
    material: '实心桦木',
    tip: '与左侧框镜像对称，先对准下层踏板的木销，再依次贴合四根横梁。',
    disassembleTip: '松开右侧 4 颗长螺丝后，水平向右平稳拉出，避免别断木销。',
    stepIndex: 4,
    assembledPos: [STOOL_METRICS.frameX, 0, 0],
    assembledRot: [0, 0, 0],
    explodeOffset: [0.15, 0, 0],
    approachOffset: [0.18, 0.02, 0],
    buildRotationSteps: 2,
    buildRotateAxis: 'y',
    trayGroup: '侧框',
  },

  // 6. Right 4 Long Screws (#105251)
  {
    id: 'screw-r-1',
    name: '长内六角螺丝（右·下后）',
    enName: 'Hex Socket Screw',
    ikeaCode: '#105251',
    category: 'hardware',
    dimensions: 'M6 × 50 mm',
    material: '哑光镀锌钢',
    tip: '锁紧右侧框与下后稳定横档。',
    disassembleTip: '拆框架时优先从此侧 4 颗螺丝开始松开。',
    stepIndex: 5,
    assembledPos: [0.1929, Y_LOWER_REAR, Z_LOWER_REAR],
    assembledRot: [0, 0, Math.PI / 2],
    explodeOffset: [0.24, -0.04, -0.14],
    approachOffset: [0.11, 0, 0],
    screwAxis: 'x',
    trayGroup: '右侧螺丝',
  },
  {
    id: 'screw-r-2',
    name: '长内六角螺丝（右·中前）',
    enName: 'Hex Socket Screw',
    ikeaCode: '#105251',
    category: 'hardware',
    dimensions: 'M6 × 50 mm',
    material: '哑光镀锌钢',
    tip: '锁紧右侧框与中前承重横梁，决定下踏板的承重刚性。',
    disassembleTip: '使用 4mm 内六角扳手旋出。',
    stepIndex: 5,
    assembledPos: [0.1929, Y_MID_FRONT, Z_MID_FRONT],
    assembledRot: [0, 0, Math.PI / 2],
    explodeOffset: [0.24, -0.02, 0.13],
    approachOffset: [0.11, 0, 0],
    screwAxis: 'x',
    trayGroup: '右侧螺丝',
  },
  {
    id: 'screw-r-3',
    name: '长内六角螺丝（右·顶后）',
    enName: 'Hex Socket Screw',
    ikeaCode: '#105251',
    category: 'hardware',
    dimensions: 'M6 × 50 mm',
    material: '哑光镀锌钢',
    tip: '锁紧右侧框与顶部后横梁。',
    disassembleTip: '旋出后即可分离右侧框。',
    stepIndex: 5,
    assembledPos: [0.1929, Y_TOP_RAIL, Z_TOP_REAR],
    assembledRot: [0, 0, Math.PI / 2],
    explodeOffset: [0.24, 0.06, -0.12],
    approachOffset: [0.11, 0, 0],
    screwAxis: 'x',
    trayGroup: '右侧螺丝',
  },
  {
    id: 'screw-r-4',
    name: '长内六角螺丝（右·顶前）',
    enName: 'Hex Socket Screw',
    ikeaCode: '#105251',
    category: 'hardware',
    dimensions: 'M6 × 50 mm',
    material: '哑光镀锌钢',
    tip: '锁紧右侧框与顶部前横梁。',
    disassembleTip: '旋出后即可分离右侧框。',
    stepIndex: 5,
    assembledPos: [0.1929, Y_TOP_RAIL, Z_TOP_FRONT],
    assembledRot: [0, 0, Math.PI / 2],
    explodeOffset: [0.24, 0.06, 0.09],
    approachOffset: [0.11, 0, 0],
    screwAxis: 'x',
    trayGroup: '右侧螺丝',
  },

  // 7. Lower Step Lock Bolt (#105111)
  {
    id: 'bolt-lower-step',
    name: '底部锁紧螺栓（下踏板）',
    enName: 'Step Lock Bolt',
    ikeaCode: '#105111',
    category: 'hardware',
    dimensions: 'M6 × 40 mm',
    material: '哑光镀锌钢',
    tip: '从下方穿过中前横梁中心孔向上拧入，彻底消除下踏板松动异响。',
    disassembleTip: '搬家拆解时，松完顶板螺栓后第二顺位拆这颗。',
    stepIndex: 6,
    assembledPos: [0, Y_MID_FRONT - 0.018 + 0.0021, Z_MID_FRONT],
    assembledRot: [0, 0, 0],
    explodeOffset: [0, -0.11, 0.13],
    approachOffset: [0, -0.1, 0],
    screwAxis: 'y',
    trayGroup: '锁紧螺栓',
  },

  // 8. Top Step + 2 Top Bolts (#105111)
  {
    id: 'top-step',
    name: '顶层踏板（含手提孔）',
    enName: 'Top Step Seat',
    category: 'step',
    dimensions: '430 × 220 × 22 mm',
    material: '实心桦木 · 经典手提镂空',
    tip: '经典长圆手提孔居中，左右各悬挑 20 mm 盖住侧框；底部两孔对准顶部前后横梁。',
    disassembleTip: '搬家拆解第一步！松开底部 2 颗螺栓后即可直接向上提起。',
    stepIndex: 7,
    assembledPos: [0, STOOL_METRICS.legTopY + STOOL_METRICS.topStepThickness / 2, -0.045],
    assembledRot: [0, 0, 0],
    explodeOffset: [0, 0.15, -0.03],
    approachOffset: [0, 0.14, 0],
    buildRotationSteps: 1,
    buildRotateAxis: 'y',
    trayGroup: '踏板',
  },
  {
    id: 'bolt-top-rear',
    name: '底部锁紧螺栓（顶板·后）',
    enName: 'Top Seat Lock Bolt',
    ikeaCode: '#105111',
    category: 'hardware',
    dimensions: 'M6 × 40 mm',
    material: '哑光镀锌钢',
    tip: '从顶部后横梁下方穿入锁紧顶板，避免顶板受压翘起。',
    disassembleTip: '将凳子侧放或翻过来，用内六角扳手最先拆下这两颗顶板螺栓。',
    stepIndex: 7,
    assembledPos: [0, Y_TOP_RAIL - 0.02 + 0.0021, Z_TOP_REAR],
    assembledRot: [0, 0, 0],
    explodeOffset: [0, 0.08, -0.12],
    approachOffset: [0, -0.1, 0],
    screwAxis: 'y',
    trayGroup: '锁紧螺栓',
  },
  {
    id: 'bolt-top-front',
    name: '底部锁紧螺栓（顶板·前）',
    enName: 'Top Seat Lock Bolt',
    ikeaCode: '#105111',
    category: 'hardware',
    dimensions: 'M6 × 40 mm',
    material: '哑光镀锌钢',
    tip: '从顶部前横梁下方穿入锁紧顶板，最后将整凳放平按压调平并复紧所有螺丝。',
    disassembleTip: '拆下这颗与后侧顶板螺栓后，顶板即可无阻取下。',
    stepIndex: 7,
    assembledPos: [0, Y_TOP_RAIL - 0.02 + 0.0021, Z_TOP_FRONT],
    assembledRot: [0, 0, 0],
    explodeOffset: [0, 0.08, 0.09],
    approachOffset: [0, -0.1, 0],
    screwAxis: 'y',
    trayGroup: '锁紧螺栓',
  },
];

export const PART_MAP: Record<string, PartSpec> = Object.fromEntries(
  PARTS.map((p) => [p.id, p]),
);

export const STEPS: StepSpec[] = [
  {
    index: 0,
    title: '摆放左侧主框',
    disassembleTitle: '平放并收起左侧主框',
    description: '将左侧实木框平放就位，确认倾斜腿朝向踏步前方，外侧 4 处沉孔朝外。',
    disassembleDescription: '所有横梁和踏板都已分离，将左侧主框平放即可装车搬运。',
    tip: '分清前后方向：斜边朝前、直边朝后。',
    partIds: ['side-frame-left'],
    hardwareSummary: '无需五金件',
    cameraPos: [-1.12, 0.72, 1.12],
    cameraTarget: [-0.08, 0.21, 0.02],
  },
  {
    index: 1,
    title: '固定四根横向承重梁',
    disassembleTitle: '拆离左侧 4 颗螺丝与横梁',
    description: '对齐下后横档、中前承重横梁与顶部两根横梁，用 4 颗 #105251 长螺丝半拧紧固定。',
    disassembleDescription: '逆时针拧出左侧 4 颗 #105251 长螺丝，依次取下四根横梁。',
    tip: '下后横档带警示贴纸的一面朝内；此时先拧八分紧，方便后面合拢。',
    partIds: [
      'lower-rear-rail',
      'mid-front-rail',
      'top-rear-rail',
      'top-front-rail',
      'screw-l-1',
      'screw-l-2',
      'screw-l-3',
      'screw-l-4',
    ],
    hardwareSummary: '4× 长内六角螺丝 #105251',
    cameraPos: [-1.18, 0.68, 0.96],
    cameraTarget: [-0.04, 0.24, 0],
    usesAllenKey: true,
  },
  {
    index: 2,
    title: '压入下踏板定位木销',
    disassembleTitle: '取下并收纳 2 根定位木销',
    description: '将 2 根 #101350 桦木定位销轻轻压入下层踏板两侧端孔，留出一半外露。',
    disassembleDescription: '水平轻晃拔出残留的 #101350 木销，单独装入零件袋以防丢失。',
    tip: '徒手推入即可，不要用硬锤敲击导致木板开裂。',
    partIds: ['dowel-left', 'dowel-right'],
    hardwareSummary: '2× 实木木销 #101350',
    cameraPos: [0.76, 0.56, 0.98],
    cameraTarget: [0, 0.22, 0.08],
  },
  {
    index: 3,
    title: '卡入下层踏板',
    disassembleTitle: '抽出下层踏板',
    description: '将下层踏板圆润前沿朝外，左侧木销对准左侧框内孔，平稳落坐于中前承重横梁之上。',
    disassembleDescription: '右侧框移开后，即可轻松向左抽离下层踏板。',
    tip: '确认底部螺孔朝下，刚好对准中前横梁中心的通孔。',
    partIds: ['lower-step'],
    hardwareSummary: '借由木销定位',
    cameraPos: [0.92, 0.68, 1.06],
    cameraTarget: [0, 0.22, 0.08],
  },
  {
    index: 4,
    title: '合拢右侧主框',
    disassembleTitle: '水平分离右侧主框',
    description: '将右侧主框对准四根横梁与下踏板木销，双手平稳推入合拢。',
    disassembleDescription: '拆完右侧螺丝后，双手水平向右匀速拉开右侧框，避免掰断木销。',
    tip: '先对准下层踏板那根木销，其余四处孔位会自然就位。',
    partIds: ['side-frame-right'],
    hardwareSummary: '对齐木销与横梁端面',
    cameraPos: [1.18, 0.72, 1.02],
    cameraTarget: [0.04, 0.23, 0.02],
  },
  {
    index: 5,
    title: '锁紧右侧框 4 颗长螺丝',
    disassembleTitle: '拧松右侧 4 颗长螺丝',
    description: '用 #100092 内六角扳手从右侧依次拧入 4 颗 #105251 长螺丝，形成稳固 A 字骨架。',
    disassembleDescription: '松开右侧 4 颗 #105251 长螺丝，准备分离右侧主框。',
    tip: '上下交叉拧紧，受力更均匀不易歪斜。',
    partIds: ['screw-r-1', 'screw-r-2', 'screw-r-3', 'screw-r-4'],
    hardwareSummary: '4× 长内六角螺丝 #105251 · #100092 扳手',
    cameraPos: [1.2, 0.66, 0.92],
    cameraTarget: [0.04, 0.24, 0],
    usesAllenKey: true,
  },
  {
    index: 6,
    title: '从下方锁牢下层踏板',
    disassembleTitle: '拆下下层踏板底部螺栓',
    description: '探到中前承重横梁下方，向上拧入 1 颗 #105111 螺栓，将下踏板牢牢拉紧在横梁上。',
    disassembleDescription: '翻转或蹲下拧出这颗 #105111 螺栓，释放下层踏板约束。',
    tip: '这颗隐蔽螺栓最容易漏装，装上后踩踏才不会嘎吱响。',
    partIds: ['bolt-lower-step'],
    hardwareSummary: '1× 锁紧螺栓 #105111',
    cameraPos: [0.68, 0.26, 0.98],
    cameraTarget: [0, 0.2, 0.08],
    usesAllenKey: true,
  },
  {
    index: 7,
    title: '安装顶层踏板并校准调平',
    disassembleTitle: '最先拆下顶层踏板',
    description: '放上带手提孔的顶层踏板，从底部穿过两根顶横梁拧入 2 颗 #105111 螺栓，再按压调平复紧全部螺丝。',
    disassembleDescription: '搬家拆解第 1 步：先从底部拧出 2 颗 #105111 顶板螺栓，直接取下顶层踏板，整凳重心更低更安全。',
    tip: '站立平放地面并轻压顶板再彻底锁紧，四条腿就不会跷跷板。',
    partIds: ['top-step', 'bolt-top-rear', 'bolt-top-front'],
    hardwareSummary: '2× 锁紧螺栓 #105111 · #100092 扳手',
    cameraPos: [0.98, 0.92, 1.04],
    cameraTarget: [0, 0.28, -0.02],
    usesAllenKey: true,
  },
];

/** Ordered interactive tasks for Build Mode (easy, gratifying pace) */
export const BUILD_TASKS: BuildTask[] = [
  {
    id: 'task-left-frame',
    interaction: 'snap',
    label: '左侧主框',
    sublabel: '实心桦木 · 1件',
    partIds: ['side-frame-left'],
    needsAlignment: true,
    primaryPartId: 'side-frame-left',
  },
  {
    id: 'task-lower-rear',
    interaction: 'snap',
    label: '下后稳定横档',
    sublabel: '含警示贴 · 1件',
    partIds: ['lower-rear-rail'],
    needsAlignment: true,
    primaryPartId: 'lower-rear-rail',
  },
  {
    id: 'task-mid-front',
    interaction: 'snap',
    label: '中前承重横梁',
    sublabel: '含中心通孔 · 1件',
    partIds: ['mid-front-rail'],
    needsAlignment: true,
    primaryPartId: 'mid-front-rail',
  },
  {
    id: 'task-top-rails',
    interaction: 'snap',
    label: '顶部前后横梁',
    sublabel: '承托顶板 · 2件',
    partIds: ['top-rear-rail', 'top-front-rail'],
    needsAlignment: false,
    primaryPartId: 'top-rear-rail',
  },
  {
    id: 'task-left-screws',
    interaction: 'screw',
    label: '左侧长螺丝包',
    sublabel: '#105251 · 4颗',
    partIds: ['screw-l-1', 'screw-l-2', 'screw-l-3', 'screw-l-4'],
    needsAlignment: false,
    primaryPartId: 'screw-l-1',
    hardwareHint: '点击锁紧，听见清脆棘轮声即固定完成',
  },
  {
    id: 'task-dowels',
    interaction: 'tap-hammer',
    tapCount: 3,
    label: '实木定位木销',
    sublabel: '#101350 · 2根',
    partIds: ['dowel-left', 'dowel-right'],
    needsAlignment: false,
    primaryPartId: 'dowel-left',
  },
  {
    id: 'task-lower-step',
    interaction: 'snap',
    label: '下层踏板',
    sublabel: '圆角实木 · 1件',
    partIds: ['lower-step'],
    needsAlignment: true,
    primaryPartId: 'lower-step',
  },
  {
    id: 'task-right-frame',
    interaction: 'snap',
    label: '右侧主框',
    sublabel: '镜像合拢 · 1件',
    partIds: ['side-frame-right'],
    needsAlignment: true,
    primaryPartId: 'side-frame-right',
  },
  {
    id: 'task-right-screws',
    interaction: 'screw',
    label: '右侧长螺丝包',
    sublabel: '#105251 · 4颗',
    partIds: ['screw-r-1', 'screw-r-2', 'screw-r-3', 'screw-r-4'],
    needsAlignment: false,
    primaryPartId: 'screw-r-1',
  },
  {
    id: 'task-lower-bolt',
    interaction: 'screw',
    label: '下踏板锁紧螺栓',
    sublabel: '#105111 · 1颗',
    partIds: ['bolt-lower-step'],
    needsAlignment: false,
    primaryPartId: 'bolt-lower-step',
  },
  {
    id: 'task-top-step',
    interaction: 'snap',
    label: '顶层踏板',
    sublabel: '经典手提孔 · 1件',
    partIds: ['top-step'],
    needsAlignment: true,
    primaryPartId: 'top-step',
  },
  {
    id: 'task-top-bolts',
    interaction: 'screw',
    label: '顶板锁紧螺栓',
    sublabel: '#105111 · 2颗',
    partIds: ['bolt-top-rear', 'bolt-top-front'],
    needsAlignment: false,
    primaryPartId: 'bolt-top-rear',
  },
];
