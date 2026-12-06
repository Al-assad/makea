import * as THREE from 'three';
import { createDowelGroup, createHexScrewGroup, createStudioMaterialPalette, finalizeBuiltPart } from '../three/materials';
import type { BuildTask, FurnitureModelDefinition, PartSpec, StepSpec, Vec3 } from '../types/furniture';
import { buildPanelPart, createPanelGeometry, rectangularOutline, type PanelBore } from './lack';

const width = 0.77;
const depth = 0.39;
const frameThickness = 0.038;
const dividerThickness = 0.016;
const dividerDepth = 0.386;
const sideHeight = width - frameThickness * 2;
const uprightHeight = (sideHeight - dividerThickness) / 2;
const innerHalf = sideHeight / 2;
const frameHalf = frameThickness / 2;
const dividerHalf = dividerThickness / 2;
const centerY = width / 2;
const sideX = centerY - frameHalf;
const lowSeam = frameThickness;
const highSeam = width - frameThickness;
const dowelZs = [-0.102, 0.102];
const boltZs = [-0.139, 0.139];
const screwLength = 0.065;
const screwHeadRadius = 0.009;
const headInset = 0.0021;
const bottomId = 'kallax-bottom';
const topId = 'kallax-top';
const leftId = 'kallax-left';
const rightId = 'kallax-right';
const horizontalId = 'kallax-divider-horizontal';
const lowerId = 'kallax-divider-lower';
const upperId = 'kallax-divider-upper';

const centerDowels = dowelZs.map((z, i) => ({
  id: `kallax-dowel-center-${i + 1}`,
  name: i === 0 ? '十字节点后木销' : '十字节点前木销',
  enName: i === 0 ? 'Rear cross-joint dowel' : 'Front cross-joint dowel',
  pos: [0, centerY, z] as Vec3,
  rot: [0, 0, 0] as Vec3,
  offset: [0, 0.105, 0] as Vec3,
  length: 0.042,
}));
const perimeterDowels = [
  { key: 'bottom', zh: '底框', en: 'Bottom frame', y: lowSeam, offset: [0, -0.065, 0] as Vec3 },
  { key: 'top', zh: '顶框', en: 'Top frame', y: highSeam, offset: [0, 0.065, 0] as Vec3 },
].flatMap(({ key, zh, en, y, offset }) => dowelZs.map((z, i) => ({
  id: `kallax-dowel-${key}-${i + 1}`,
  name: `${zh}${i === 0 ? '后' : '前'}木销`,
  enName: `${en} ${i === 0 ? 'rear' : 'front'} dowel`,
  pos: [0, y, z] as Vec3,
  rot: [0, 0, 0] as Vec3,
  offset,
  length: 0.032,
}))).concat([
  { id: 'kallax-dowel-left', name: '左侧板木销', enName: 'Left side panel dowel', pos: [-innerHalf, centerY, 0], rot: [0, 0, Math.PI / 2], offset: [-0.073, 0, 0], length: 0.032 },
  { id: 'kallax-dowel-right', name: '右侧板木销', enName: 'Right side panel dowel', pos: [innerHalf, centerY, 0], rot: [0, 0, -Math.PI / 2], offset: [0.073, 0, 0], length: 0.032 },
]);
const dowelIds = (dowels: typeof centerDowels) => dowels.map(({ id }) => id);

const screwGroups = [
  { key: 'bottom', zh: '底框', en: 'Bottom frame', y: headInset, step: 5, direction: -1 },
  { key: 'top', zh: '顶框', en: 'Top frame', y: width - headInset, step: 6, direction: 1 },
].map((group) => ({
  ...group,
  screws: [
    { corner: 'fr', zh: '右前', en: 'front right', x: sideX, z: boltZs[1] },
    { corner: 'fl', zh: '左前', en: 'front left', x: -sideX, z: boltZs[1] },
    { corner: 'br', zh: '右后', en: 'back right', x: sideX, z: boltZs[0] },
    { corner: 'bl', zh: '左后', en: 'back left', x: -sideX, z: boltZs[0] },
  ].map((corner) => ({ ...corner, id: `kallax-screw-${group.key}-${corner.corner}` })),
}));
const [bottomScrewIds, topScrewIds] = screwGroups.map(({ screws }) => screws.map(({ id }) => id));

const panelParts: PartSpec[] = [
  {
    id: lowerId,
    name: '下方竖隔板',
    enName: 'Lower upright divider',
    category: 'panel',
    dimensions: '339 × 386 × 16 mm',
    material: '浅橡木饰面',
    tip: '将短隔板立起，窄边的两个木销孔朝上，先扶稳再接中隔板。',
    disassembleTip: '抬走横隔板后平放下隔板，保护裸露的窄边。',
    stepIndex: 0,
    assembledPos: [0, lowSeam + uprightHeight / 2, 0],
    assembledRot: [0, 0, 0],
    explodeOffset: [-0.12, -0.08, 0.18],
    approachOffset: [0, 0.065, 0],
    buildRotationSteps: 1,
    buildRotateAxis: 'z',
    iconKind: 'panel',
  },
  {
    id: horizontalId,
    name: '贯通横隔板',
    enName: 'Full-width horizontal divider',
    category: 'panel',
    dimensions: '694 × 386 × 16 mm',
    material: '浅橡木饰面',
    tip: '把横板中央的两个孔套入下隔板的木销，左右伸出长度应相等。',
    disassembleTip: '抽走上隔板后，双手托起横隔板两端，顺木销方向取下。',
    stepIndex: 1,
    assembledPos: [0, centerY, 0],
    assembledRot: [0, 0, 0],
    explodeOffset: [0, 0, 0.26],
    approachOffset: [0, 0.12, 0],
    buildRotationSteps: 1,
    buildRotateAxis: 'x',
    iconKind: 'panel',
  },
  {
    id: upperId,
    name: '上方竖隔板',
    enName: 'Upper upright divider',
    category: 'panel',
    dimensions: '339 × 386 × 16 mm',
    material: '浅橡木饰面',
    tip: '将上隔板的两孔对准穿过横板的木销，与下隔板对成一线。',
    disassembleTip: '沿木销方向轻提上隔板，移动时用软垫隔开两片竖板。',
    stepIndex: 1,
    assembledPos: [0, highSeam - uprightHeight / 2, 0],
    assembledRot: [0, 0, 0],
    explodeOffset: [0.13, 0.1, 0.175],
    approachOffset: [0, 0.215, 0],
    buildRotationSteps: 1,
    buildRotateAxis: 'z',
    iconKind: 'panel',
  },
  {
    id: bottomId,
    name: '厚底板',
    enName: 'Thick bottom frame panel',
    category: 'frame',
    dimensions: '770 × 390 × 38 mm',
    material: '浅橡木饰面',
    tip: '两端沉孔朝外，中央木销孔朝内。扶稳十字组件再压合。',
    disassembleTip: '拆掉左右侧板后托住十字组件，让其与底框沿木销轴缓慢分离。',
    stepIndex: 3,
    assembledPos: [0, frameHalf, 0],
    assembledRot: [0, 0, 0],
    explodeOffset: [0, -0.16, 0],
    approachOffset: [0, -0.11, 0],
    buildRotationSteps: 2,
    buildRotateAxis: 'x',
    iconKind: 'panel',
  },
  ...[
    { id: leftId, zh: '左', en: 'Left', side: -1 },
    { id: rightId, zh: '右', en: 'Right', side: 1 },
  ].map(({ id, zh, en, side }): PartSpec => ({
    id,
    name: `${zh}侧厚框板`,
    enName: `${en} thick frame panel`,
    category: 'frame',
    dimensions: '694 × 390 × 38 mm',
    material: '浅橡木饰面',
    tip: '侧板中间的木销孔朝向横隔板，端面的大孔对准底板沉孔。',
    disassembleTip: '所有螺丝卸下后，托住侧板沿横向退离木销。',
    stepIndex: 3,
    assembledPos: [side * sideX, centerY, 0],
    assembledRot: [0, 0, 0],
    explodeOffset: [side * 0.22, 0, 0],
    approachOffset: [side * 0.135, 0, 0],
    buildRotationSteps: side === -1 ? 2 : 0,
    buildRotateAxis: 'y',
    iconKind: 'panel',
  })),
  {
    id: topId,
    name: '厚顶板',
    enName: 'Thick top frame panel',
    category: 'frame',
    dimensions: '770 × 390 × 38 mm',
    material: '浅橡木饰面',
    tip: '平举顶板落进上方木销，使四个沉孔分别对准两块侧框。',
    disassembleTip: '卸掉上下螺丝以后扶稳两侧，双手平抬顶板。',
    stepIndex: 4,
    assembledPos: [0, width - frameHalf, 0],
    assembledRot: [0, 0, 0],
    explodeOffset: [0, 0.22, 0],
    approachOffset: [0, 0.13, 0],
    buildRotationSteps: 2,
    buildRotateAxis: 'x',
    iconKind: 'step-top',
  },
];

const parts: PartSpec[] = [
  ...panelParts,
  ...[...centerDowels, ...perimeterDowels].map(({ id, name, enName, pos, rot, offset, length }): PartSpec => ({
    id,
    name,
    enName,
    ikeaCode: '#101350',
    category: 'hardware',
    dimensions: `Ø 8.4 × ${Math.round(length * 1000)} mm`,
    material: '实木',
    tip: '用手沿孔轴压入木销，留出露头与相邻板件接合。',
    disassembleTip: '沿孔轴缓慢拔出。紧销可以原位保留并加盖保护。',
    stepIndex: length === 0.042 ? 0 : 2,
    assembledPos: pos,
    assembledRot: rot,
    explodeOffset: [offset[0] * 1.8, offset[1] * 1.5, pos[2] < 0 ? -0.07 : 0.07],
    approachOffset: offset,
    trayGroup: 'kallax-dowels',
    iconKind: 'dowel',
  })),
  ...screwGroups.flatMap(({ zh, en, y, step, direction, screws }) =>
    screws.map(({ id, zh: cornerZh, en: cornerEn, x, z }): PartSpec => ({
      id,
      name: `${zh}${cornerZh}内六角螺丝`,
      enName: `${en} ${cornerEn} hex socket screw`,
      ikeaCode: '#104322',
      category: 'hardware',
      dimensions: 'Ø 6 × 65 mm（螺杆）',
      material: '镀锌钢',
      tip: '先用手送入几牙，四颗都咬住后再交叉锁紧，头部应齐平。',
      disassembleTip: '用合适的内六角扳手交叉逐颗松开，手托侧框防止框板移位。',
      stepIndex: step,
      assembledPos: [x, y, z],
      assembledRot: [direction === 1 ? Math.PI : 0, 0, 0],
      explodeOffset: [Math.sign(x) * 0.025, direction * 0.115, Math.sign(z) * 0.038],
      approachOffset: [0, direction * 0.085, 0],
      screwAxis: 'y',
      trayGroup: 'kallax-screws',
      iconKind: 'screw',
    })),
  ),
];

const steps: StepSpec[] = [
  {
    index: 0,
    title: '准备下隔板和中央木销',
    disassembleTitle: '取下中央木销并包好隔板',
    description: '在软垫上扶稳一块短隔板，沿窄边的两个孔压入中央木销。',
    disassembleDescription: '取下两枚中央木销装袋，再把短隔板包起来。卡得紧的木销可原位保留。',
    tip: '先分清较长的中央木销和外围木销，中央销要接合三块隔板。',
    partIds: [lowerId, ...dowelIds(centerDowels)],
    hardwareSummary: '下隔板 × 1 · #101350 × 2',
    cameraPos: [0.92, 0.64, 1.16],
    cameraTarget: [0, 0.24, 0],
  },
  {
    index: 1,
    title: '搭成十字隔板',
    disassembleTitle: '拆开十字隔板',
    description: '把横隔板套入中央木销，再接上另一块短隔板，让两块竖隔板排在一条线上。',
    disassembleDescription: '扶住十字组件，先沿木销取下上隔板，再双手平举移开横隔板。',
    tip: '插不顺时抬起对正两个孔。尤其不要敲击薄隔板的边角。',
    partIds: [horizontalId, upperId],
    hardwareSummary: '横隔板 × 1 · 上隔板 × 1',
    cameraPos: [1.25, 0.95, 1.53],
    cameraTarget: [0, 0.39, 0],
  },
  {
    index: 2,
    title: '装入六枚外围木销',
    disassembleTitle: '收好外围木销',
    description: '在十字组件的上、下端各装两枚木销，横隔板左、右端各装一枚。',
    disassembleDescription: '顺孔轴收起外围木销，分开放置中央木销；留在板内的用软垫挡住销头。',
    tip: '轻推到位即可。每个接缝的木销都应留出足够长度。',
    partIds: dowelIds(perimeterDowels),
    hardwareSummary: '#101350 × 6',
    cameraPos: [1.26, 0.95, 1.63],
    cameraTarget: [0, 0.38, 0],
  },
  {
    index: 3,
    title: '合拢底框与两片侧框',
    disassembleTitle: '依次分离侧框和底框',
    description: '将十字组件压入底框木销孔，再从左右合上两块侧框。对好中间木销和两端螺丝孔。',
    disassembleDescription: '两人扶好组件，沿横向取下两块侧框，再沿木销方向分离底框。',
    tip: '先确认侧框上下端贴紧。用螺丝强行拉平歪斜的接口容易损坏饰面。',
    partIds: [bottomId, leftId, rightId],
    hardwareSummary: '底框 × 1 · 侧框 × 2',
    cameraPos: [1.27, 0.94, 1.62],
    cameraTarget: [0, 0.37, 0],
  },
  {
    index: 4,
    title: '放下顶框板',
    disassembleTitle: '平抬顶框板',
    description: '抬平顶框板，让中央两孔套住上隔板木销，再检查顶板与左右侧框是否齐平。',
    disassembleDescription: '底部和顶部的螺丝都拆下后，一人扶框，一人双手均匀抬起顶板。',
    tip: '沉孔朝上。四角有一角翘起时，重对木销再下压。',
    partIds: [topId],
    hardwareSummary: '顶框 × 1',
    cameraPos: [1.32, 1.16, 1.56],
    cameraTarget: [0, 0.44, 0],
  },
  {
    index: 5,
    title: '锁紧四颗底框螺丝',
    disassembleTitle: '松开四颗底框螺丝',
    description: '两人扶住柜体并垫软布翻放。从底板外侧旋入四颗内六角螺丝，再沿对角线拧紧。',
    disassembleDescription: '柜体稳稳托在软垫上，逆时针逐颗松开底框螺丝。边卸边扶住两片侧板。',
    tip: '让四颗先都咬住，再分两轮收紧。感觉费力时回退检查螺纹。',
    partIds: bottomScrewIds,
    hardwareSummary: '#104322 × 4 · 内六角扳手',
    cameraPos: [1.02, -0.09, 1.34],
    cameraTarget: [0, 0.14, 0],
    usesAllenKey: true,
  },
  {
    index: 6,
    title: '锁紧顶框并检查四格',
    disassembleTitle: '清空四格并松开顶框螺丝',
    description: '从顶板外侧装上余下四颗螺丝，交叉收紧。扶正后确认四格接缝齐平。',
    disassembleDescription: '把书和收纳盒取空，两人把柜体放到软垫上，交叉卸下顶板四颗螺丝并装袋。',
    tip: '螺丝头收进沉孔即可停手。放回使用位置后检查柜体是否晃动。',
    partIds: topScrewIds,
    hardwareSummary: '#104322 × 4 · 内六角扳手',
    cameraPos: [1.21, 1.26, 1.54],
    cameraTarget: [0, 0.48, 0],
    usesAllenKey: true,
  },
];

const buildTasks: BuildTask[] = [
  { id: 'kallax-fit-lower', interaction: 'snap', label: '立起下隔板', sublabel: '对齐竖板方向', partIds: [lowerId], primaryPartId: lowerId, needsAlignment: true },
  { id: 'kallax-fit-center-dowels', interaction: 'tap-hammer', tapCount: 3, label: '插入中央木销', sublabel: '两枚长销连接三块隔板', partIds: dowelIds(centerDowels), primaryPartId: centerDowels[0].id, needsAlignment: false, hardwareHint: '#101350 × 2' },
  { id: 'kallax-fit-horizontal', interaction: 'snap', label: '套入横隔板', sublabel: '让两枚中央销穿过板件', partIds: [horizontalId], primaryPartId: horizontalId, needsAlignment: true },
  { id: 'kallax-fit-upper', interaction: 'snap', label: '接上上隔板', sublabel: '让上下隔板排成一条线', partIds: [upperId], primaryPartId: upperId, needsAlignment: true },
  { id: 'kallax-fit-perimeter-dowels', interaction: 'tap-hammer', tapCount: 3, label: '装六枚外围木销', sublabel: '为十字组件的四端接上定位销', partIds: dowelIds(perimeterDowels), primaryPartId: perimeterDowels[0].id, needsAlignment: false, hardwareHint: '#101350 × 6' },
  { id: 'kallax-fit-bottom', interaction: 'snap', label: '落下厚底板', sublabel: '让沉孔朝外，木销孔朝上', partIds: [bottomId], primaryPartId: bottomId, needsAlignment: true },
  { id: 'kallax-fit-sides', interaction: 'snap', label: '合上左右侧框', sublabel: '中间的木销孔朝向隔板', partIds: [leftId, rightId], primaryPartId: leftId, needsAlignment: true },
  { id: 'kallax-fit-top', interaction: 'snap', label: '盖上厚顶板', sublabel: '对准中央木销和侧框孔位', partIds: [topId], primaryPartId: topId, needsAlignment: true },
  { id: 'kallax-tighten-bottom', interaction: 'screw', label: '锁紧底部螺丝', sublabel: '长按转动扳手，让四颗螺丝就位', partIds: bottomScrewIds, primaryPartId: bottomScrewIds[0], needsAlignment: false, hardwareHint: '#104322 × 4' },
  { id: 'kallax-tighten-top', interaction: 'screw', label: '锁紧顶部螺丝', sublabel: '长按完成最后四颗螺丝', partIds: topScrewIds, primaryPartId: topScrewIds[0], needsAlignment: false, hardwareHint: '#104322 × 4' },
];

const dowelRadius = 0.00445;
const shaftRadius = 0.0042;

function blindBore(mouth: Vec3, axis: 'x' | 'y', side: -1 | 1, radius: number, reach: number): PanelBore {
  return { mouth, axis, side, profile: [[0, radius], [reach, radius], [reach, 0]] };
}

function buildParts() {
  const palette = createStudioMaterialPalette();
  const result = new Map<string, ReturnType<typeof buildPanelPart>>();
  const addPanel = (id: string, w: number, h: number, d: number, bores: PanelBore[]) => {
    const geometry = createPanelGeometry(rectangularOutline(w, d), h, bores);
    result.set(id, buildPanelPart(id, geometry, palette.oak, palette.edge));
  };

  for (const [id, outside] of [[bottomId, -1], [topId, 1]] as const) {
    const inside = outside === 1 ? -1 : 1;
    const bores = dowelZs.map((z) => blindBore([0, inside * frameHalf, z], 'y', inside, dowelRadius, 0.0165));
    for (const z of boltZs) {
      for (const x of [-sideX, sideX]) {
        bores.push({
          mouth: [x, outside * frameHalf, z],
          axis: 'y',
          side: outside,
          profile: [[0, 0.00935], [0.0043, 0.00935], [0.0043, shaftRadius], [frameThickness, shaftRadius]],
        });
        bores.push({ mouth: [x, inside * frameHalf, z], axis: 'y', side: inside, profile: [[0, shaftRadius]] });
      }
    }
    addPanel(id, width, frameThickness, depth, bores);
  }
  for (const [id, inner] of [[leftId, 1], [rightId, -1]] as const) {
    const bores = [blindBore([inner * frameHalf, 0, 0], 'x', inner, dowelRadius, 0.0165)];
    for (const z of boltZs) {
      bores.push(
        blindBore([0, -innerHalf, z], 'y', -1, shaftRadius, 0.0315),
        blindBore([0, innerHalf, z], 'y', 1, shaftRadius, 0.0315),
      );
    }
    addPanel(id, frameThickness, sideHeight, depth, bores);
  }

  const crossBores = [
    blindBore([-innerHalf, 0, 0], 'x', -1, dowelRadius, 0.0165),
    blindBore([innerHalf, 0, 0], 'x', 1, dowelRadius, 0.0165),
  ];
  for (const z of dowelZs) {
    crossBores.push(
      { mouth: [0, dividerHalf, z], axis: 'y', side: 1, profile: [[0, dowelRadius], [dividerThickness, dowelRadius]] },
      { mouth: [0, -dividerHalf, z], axis: 'y', side: -1, profile: [[0, dowelRadius]] },
    );
  }
  addPanel(horizontalId, sideHeight, dividerThickness, dividerDepth, crossBores);
  for (const [id, centerSide] of [[lowerId, 1], [upperId, -1]] as const) {
    const end = uprightHeight / 2;
    const outerSide = centerSide === 1 ? -1 : 1;
    const bores = dowelZs.flatMap((z) => [
      blindBore([0, centerSide * end, z], 'y', centerSide, dowelRadius, 0.0135),
      blindBore([0, outerSide * end, z], 'y', outerSide, dowelRadius, 0.0165),
    ]);
    addPanel(id, dividerThickness, uprightHeight, dividerDepth, bores);
  }

  for (const { id, length } of [...centerDowels, ...perimeterDowels]) {
    result.set(id, finalizeBuiltPart(id, createDowelGroup(palette.dowel, palette.edge, length), false, true));
  }
  for (const { screws } of screwGroups) {
    for (const { id } of screws) {
      const screw = createHexScrewGroup(screwLength, palette.steel, palette.socket, palette.edge, screwHeadRadius);
      result.set(id, finalizeBuiltPart(id, screw, false));
    }
  }
  return result;
}

export const kallaxModel: FurnitureModelDefinition = {
  meta: {
    id: 'kallax',
    series: 'KALLAX',
    cnName: '卡莱克 2×2 四格书架',
    subtitle: '浅橡木 · 厚边框和通透四格',
    articleNumber: '202.758.14',
    category: 'shelf',
    categoryLabel: '书架与搁架',
    dimensions: '77 × 39 × 77 cm',
    materialSummary: '浅橡木饰面 · 8 枚实木木销 · 8 颗内六角螺丝',
    difficulty: '进阶',
    estimatedMinutes: 25,
    partCount: 7,
    hardwareCount: 16,
    tagline: '先用薄隔板搭出四格，再以三十八毫米厚框包合。',
    swatchHex: '#E3CDA9',
    floorRingRadius: 0.54,
    defaultCameraPos: [1.43, 1.16, 1.86],
    defaultCameraTarget: [0, 0.365, 0],
    heroCameraPos: [1.27, 1.02, 1.65],
    heroCameraTarget: [0, 0.395, 0],
  },
  parts,
  steps,
  buildTasks,
  buildParts,
};
