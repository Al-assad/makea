import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createDowelGroup, createStudioMaterialPalette, finalizeBuiltPart } from '../three/materials';
import type { BuildTask, BuiltPartObject, FurnitureModelDefinition, PartSpec, StepSpec, Vec3 } from '../types/furniture';
import { buildCamFastener, buildPanelPart, createPanelGeometry, rectangularOutline, type PanelBore } from './lack';

const width = 0.800;
const depth = 0.280;
const height = 2.020;
const panel = 0.018;
const halfPanel = panel / 2;
const insideX = width / 2 - panel;
const sideX = width / 2 - halfPanel;
const bottomY = 0.072;
const fixedY = 1.0415;
const topY = height - halfPanel;
const kickY = (bottomY - halfPanel) / 2;
const kickZ = 0.104;
const grooveZ = -0.129;
const grooveDepth = 0.0055;
const grooveWidth = 0.005;
const backWidth = insideX * 2 + 0.009;
const backBottom = bottomY + halfPanel - 0.0045;
const backTop = topY - halfPanel + 0.0045;
const shelfDepth = 0.256;
const shelfZ = 0.007;
const pegZs = [-0.092, 0.092];
const pegRows = Array.from({ length: 59 }, (_, i) => 0.128 + i * 0.032);
const pegRadius = 0.003;
const leftId = 'billy-left';
const rightId = 'billy-right';
const bottomId = 'billy-bottom';
const kickId = 'billy-kick';
const topId = 'billy-top';
const fixedId = 'billy-fixed';
const backId = 'billy-back';

const shelves = [pegRows[8], pegRows[18], pegRows[38], pegRows[48]].map((pinY, i) => ({
  id: `billy-shelf-${i + 1}`, pinY, index: i,
  pegs: ([-1, 1] as const).flatMap((side) => pegZs.map((z) => ({
    id: `billy-peg-${i + 1}-${side === -1 ? 'l' : 'r'}${z > 0 ? 'f' : 'b'}`, side, z,
  }))),
  y: pinY + pegRadius + halfPanel, name: ['下部第一活动搁板', '下部第二活动搁板', '上部第一活动搁板', '上部第二活动搁板'][i],
}));
const pegIds = (pegs: typeof shelves[number]['pegs']) => pegs.map(({ id }) => id);
const bolts = [
  { key: 'bottom', zh: '底部', y: bottomY, z: 0.020 },
  { key: 'fixed', zh: '固定层板', y: fixedY, z: 0.020 },
  { key: 'top', zh: '顶部', y: topY, z: 0.020 },
].flatMap((row) => ([-1, 1] as const).map((side) => ({
  ...row, side, id: `billy-screw-${row.key}-${side === -1 ? 'left' : 'right'}`,
})));
const boltIds = bolts.map(({ id }) => id);
const dowels = [
  { key: 'base', zh: '底板', y: bottomY, z: 0.076 },
  { key: 'kick', zh: '踢脚板', y: kickY, z: kickZ },
].flatMap((row) => ([-1, 1] as const).map((side) => ({
  ...row, side, id: `billy-dowel-${row.key}-${side === -1 ? 'left' : 'right'}`,
})));
const dowelIds = dowels.map(({ id }) => id);

type BoardData = Omit<PartSpec, 'category' | 'material' | 'assembledRot'>;
const boards: BoardData[] = [
  ...([leftId, rightId] as const).map((id, index): BoardData => ({
    id, name: index === 0 ? '左高侧板' : '右高侧板',
    enName: index === 0 ? 'Left gable' : 'Right gable', dimensions: '2020 × 280 × 18 mm',
    stepIndex: 0, assembledPos: [index === 0 ? -sideX : sideX, height / 2, 0],
    explodeOffset: [index === 0 ? -0.23 : 0.23, 0, 0],
    approachOffset: [index === 0 ? -0.17 : 0.17, 0, 0],
    buildRotationSteps: 2, buildRotateAxis: 'y', iconKind: 'panel',
    tip: '让密集的层板排孔对向柜内，后缘长槽朝向柜后。',
    disassembleTip: '平放书架后再分开侧板。长板搬运时两端同时托住。',
  })),
  {
    id: bottomId, name: '底板', enName: 'Bottom panel', dimensions: '764 × 280 × 18 mm',
    stepIndex: 0, assembledPos: [0, bottomY, 0], explodeOffset: [0, -0.12, 0.09], approachOffset: [0, 0, 0],
    buildRotationSteps: 2, buildRotateAxis: 'x', iconKind: 'panel',
    tip: '底板背槽朝上，前缘应比内缩踢脚板略凸出。',
    disassembleTip: '沿木销轴让侧板分离，再取出底板。',
  },
  {
    id: kickId, name: '内缩踢脚板', enName: 'Recessed plinth', dimensions: '764 × 63 × 18 mm',
    stepIndex: 0, assembledPos: [0, kickY, kickZ], explodeOffset: [0, 0, 0.19], approachOffset: [0, 0, 0],
    iconKind: 'panel',
    tip: '踢脚板在底板下方靠前，和柜体前缘留出一小段退让。',
    disassembleTip: '从侧板木销取下踢脚板，注意保护细长板件的边角。',
  },
  {
    id: backId, name: '滑入式薄背板', enName: 'Slide-in backboard', dimensions: '773 × 1930 × 3.5 mm',
    stepIndex: 1, assembledPos: [0, (backBottom + backTop) / 2, grooveZ],
    explodeOffset: [0, 0.08, -0.24], approachOffset: [0, 0.61, 0],
    buildRotationSteps: 2, buildRotateAxis: 'y', iconKind: 'back-panel',
    tip: '两边同时进槽，沿槽下滑到碰到底板。实装时可将柜体平放，留出足够推入空间。',
    disassembleTip: '卸去顶板后沿后槽抽出，保持整片背板平直。',
  },
  {
    id: fixedId, name: '居中固定承重层板', enName: 'Fixed load-bearing shelf', dimensions: '764 × 256 × 18 mm',
    stepIndex: 2, assembledPos: [0, fixedY, shelfZ], explodeOffset: [0, 0, 0.25], approachOffset: [0, 0, 0.29],
    buildRotationSteps: 1, buildRotateAxis: 'x', iconKind: 'panel',
    tip: '固定层板两端的大孔与侧板中段锁孔相对。这一层应留在中段。',
    disassembleTip: '松开两侧锁紧件后，双手把固定层板向前平平抽走。',
  },
  {
    id: topId, name: '顶板', enName: 'Top panel', dimensions: '764 × 280 × 18 mm',
    stepIndex: 2, assembledPos: [0, topY, 0], explodeOffset: [0, 0.2, 0], approachOffset: [0, 0.15, 0],
    buildRotationSteps: 2, buildRotateAxis: 'x', iconKind: 'panel',
    tip: '盖板后槽向下扣住背板，左右端孔对齐高侧板。',
    disassembleTip: '松开顶端锁紧件后双手抬离顶板，给背板退出留空。',
  },
  ...shelves.map(({ id, name, index, y }): BoardData => ({
    id, name, enName: `Adjustable shelf ${index + 1}`, dimensions: '762 × 256 × 18 mm',
    stepIndex: index + 4, assembledPos: [0, y, shelfZ],
    explodeOffset: [0, 0.035, 0.27 + index * 0.06], approachOffset: [0, 0.004, 0.28],
    iconKind: 'panel', tip: '先确认同一层的四枚托钉在同一高度，再平放搁板。',
    disassembleTip: '先向上抬搁板少许，托住两端向柜前取出；托钉接着取下装袋。',
  })),
];

const parts: PartSpec[] = [
  ...boards.map((board): PartSpec => ({
    ...board, category: 'panel', assembledRot: [0, 0, 0],
    material: board.id === backId ? '哑光白纤维板' : '哑光白饰面板',
  })),
  ...dowels.map(({ id, zh, side, y, z }): PartSpec => ({
    id, name: `${zh}${side === -1 ? '左' : '右'}木销`, enName: 'Base frame dowel', ikeaCode: '#101350',
    category: 'hardware', dimensions: 'Ø 8.4 × 28 mm', material: '实木', stepIndex: 0,
    assembledPos: [side * insideX, y, z], assembledRot: [0, 0, side * Math.PI / 2],
    explodeOffset: [side * 0.095, 0.04, 0.07], approachOffset: [side * 0.048, 0, 0],
    trayGroup: 'billy-dowels', iconKind: 'dowel',
    tip: '各在底板和踢脚板两端压入一枚木销，留半长用于接合侧板。',
    disassembleTip: '紧木销可留在板件上并保护露头，松动木销集中装袋。',
  })),
  ...bolts.map(({ id, zh, side, y, z }): PartSpec => ({
    id, name: `${zh}${side === -1 ? '左' : '右'}偏心锁扣`,
    enName: 'Carcass locking screw', ikeaCode: '#118331', category: 'hardware',
    material: '镀锌钢', dimensions: 'Ø 12 mm 偏心锁扣', stepIndex: 3,
    assembledPos: [side * (width / 2 - 0.0021), y, z], assembledRot: [0, 0, side * Math.PI / 2],
    explodeOffset: [side * 0.14, 0, 0], approachOffset: [side * 0.09, 0, 0],
    screwAxis: 'x', trayGroup: 'billy-screws', iconKind: 'screw',
    tip: '六颗先轻拧定位，再按两侧交替收紧，注意框架是否方正。',
    disassembleTip: '将书架平放后松开六颗偏心锁扣，按上、中、下分装。',
  })),
  ...shelves.flatMap(({ pegs, name, pinY, index }) => pegs.map(({ id, side, z }): PartSpec => ({
    id, name: `${name}·${side === -1 ? '左' : '右'}${z > 0 ? '前' : '后'}托钉`,
    enName: 'Shelf support peg', category: 'hardware',
    dimensions: 'Ø 6 × 16 mm', material: '镀锌钢', stepIndex: index + 4,
    assembledPos: [side * insideX, pinY, z], assembledRot: [0, 0, Math.PI / 2],
    explodeOffset: [-side * 0.045, 0.05, 0.16 + index * 0.045], approachOffset: [-side * 0.044, 0, 0],
    trayGroup: 'billy-pegs', iconKind: 'dowel',
    tip: '在同一层左右排孔各插两颗托钉，四个承托端都朝柜内。',
    disassembleTip: '取下搁板后再沿孔轴拔出托钉，避免把排孔撬大。',
  }))),
];

const guidePosition: Vec3 = [2.45, 1.60, 3.23];
const guideTarget: Vec3 = [0, 0.99, 0];
const steps: StepSpec[] = [
  {
    index: 0, title: '接好左右侧板、底板和踢脚板', disassembleTitle: '拆下两侧板、底板和踢脚板',
    description: '在软垫上将侧板平码，装入底板与内缩踢脚板，用四枚木销对齐左右接缝。',
    disassembleDescription: '确认框架已卸去锁紧件。保持柜体平放，从木销方向分离两侧，再收好底板与踢脚板。',
    tip: '排孔朝内、背槽同向；踢脚板位于前侧并略向里缩。',
    partIds: [leftId, rightId, bottomId, kickId, ...dowelIds], hardwareSummary: '侧板 × 2 · 底板 × 1 · 踢脚板 × 1 · #101350 × 4',
    cameraPos: guidePosition, cameraTarget: guideTarget,
  },
  {
    index: 1, title: '沿后槽滑入薄背板', disassembleTitle: '沿槽抽出薄背板',
    description: '把背板两边同时送入左右背槽，缓缓推到底板槽。书架平放时操作更方便。',
    disassembleDescription: '确保顶板已经取出，握住背板两边，沿直线抽出并整片平放。',
    tip: '两侧有一边卡住时先退回一点重新找槽，薄板折弯后难以恢复。',
    partIds: [backId], hardwareSummary: '薄背板 × 1',
    cameraPos: [2.72, 1.92, 3.48], cameraTarget: [0, 1.20, -0.06],
  },
  {
    index: 2, title: '放入固定层板，盖好顶板', disassembleTitle: '抬走顶板，抽出固定层板',
    description: '固定层板放到柜身中段，对准端孔。顶板的后槽扣住背板上缘。',
    disassembleDescription: '螺杆拆完后扶稳侧板，先抬离顶板，再将固定层板向前抽出。',
    tip: '固定层板与活动搁板的连接孔不同，装前认清中段的大孔。',
    partIds: [fixedId, topId], hardwareSummary: '固定层板 × 1 · 顶板 × 1',
    cameraPos: guidePosition, cameraTarget: guideTarget,
  },
  {
    index: 3, title: '锁紧柜体与固定层板', disassembleTitle: '松开上中下六颗偏心锁扣',
    description: '连接底板、固定层板和顶板的每条接缝各有左右两颗螺杆，逐颗起牙后交替收紧。',
    disassembleDescription: '两人离墙放下柜体，用软垫托住。依次松开顶端、中段和底端的锁紧件。',
    tip: '立起后请按实物说明安装适合墙体的防倾倒固定件，再放书。',
    partIds: [boltIds[3], ...boltIds.filter((id) => id !== boltIds[3])], hardwareSummary: '#118331 × 6 · 十字螺丝刀',
    cameraPos: [2.74, 1.59, 2.95], cameraTarget: guideTarget,
  },
  ...shelves.map(({ id, pegs, index, pinY, name }): StepSpec => ({
    index: index + 4, title: `安放${name}`, disassembleTitle: `取出${name}`,
    description: `在同一水平排孔内插入四枚托钉，将${name}放平，检查四角都受到支撑。`,
    disassembleDescription: '取空搁板上的东西，双手托住两端略抬后向前取出，再拔下四枚托钉。',
    tip: '低头从侧面核对四枚托钉高度，轻压搁板四角确认无晃动。',
    partIds: [...pegIds(pegs), id], hardwareSummary: '活动搁板 × 1 · 托钉 × 4',
    cameraPos: [2.34, 1.39 + pinY * 0.19, 3.28], cameraTarget: [0, 0.92 + pinY * 0.08, 0.02],
  })),
];

const buildTasks: BuildTask[] = [
  { id: 'billy-fit-left', interaction: 'snap', label: '摆好左侧板', sublabel: '让排孔面向柜内', partIds: [leftId], primaryPartId: leftId, needsAlignment: true },
  { id: 'billy-fit-base', interaction: 'snap', label: '放入底板与踢脚板', sublabel: '辨认底板的背槽和前沿', partIds: [bottomId, kickId], primaryPartId: bottomId, needsAlignment: true },
  { id: 'billy-fit-dowels', interaction: 'tap-hammer', tapCount: 3, label: '插入四枚底部木销', sublabel: '连接底板和踢脚板到两侧', partIds: dowelIds, primaryPartId: dowelIds[0], needsAlignment: false, hardwareHint: '#101350 × 4' },
  { id: 'billy-fit-right', interaction: 'snap', label: '合上右侧板', sublabel: '让两侧的排孔与背槽对应', partIds: [rightId], primaryPartId: rightId, needsAlignment: true },
  { id: 'billy-slide-back', interaction: 'slide-track', label: '滑入薄背板', sublabel: '转正背板并从后槽送入', partIds: [backId], primaryPartId: backId, needsAlignment: true },
  { id: 'billy-fit-top-fixed', interaction: 'snap', label: '放入固定层板与顶板', sublabel: '对准左右两侧的锁孔', partIds: [fixedId, topId], primaryPartId: fixedId, needsAlignment: true },
  { id: 'billy-tighten', interaction: 'cam-lock', label: '锁紧六颗螺杆', sublabel: '转动偏心轮锁紧底板、固定层板和顶板', partIds: boltIds, primaryPartId: boltIds[3], needsAlignment: false, hardwareHint: '#118331 × 6' },
  ...shelves.flatMap(({ id, pegs, index, name }): BuildTask[] => [{
    id: `billy-latch-pegs-${index + 1}`, interaction: 'click-latch', label: `扣合${name}托钉`, sublabel: '四枚托钉放在同一水平排孔',
    partIds: pegIds(pegs), primaryPartId: pegs[0].id, needsAlignment: false, hardwareHint: '层板托钉 × 4',
  }, {
    id: `billy-fit-shelf-${index + 1}`, interaction: 'snap', label: `放置${name}`, sublabel: '平放在四枚已扣好的托钉上',
    partIds: [id], primaryPartId: id, needsAlignment: false,
  }]),
];

function grooveProfile(inner: -1 | 1): [number, number][] {
  const rear = grooveZ - grooveWidth / 2;
  const front = grooveZ + grooveWidth / 2;
  const profile: [number, number][] = [
    [-halfPanel, -depth / 2], [halfPanel, -depth / 2],
    [halfPanel, rear], [halfPanel - grooveDepth, rear],
    [halfPanel - grooveDepth, front], [halfPanel, front],
    [halfPanel, depth / 2], [-halfPanel, depth / 2],
  ];
  return inner === 1 ? profile : profile.map(([x, z]): [number, number] => [-x, z]).reverse();
}

function bore(mouth: Vec3, side: -1 | 1, radius: number, reach: number): PanelBore {
  return { mouth, axis: 'x', side, profile: [[0, radius], [reach, radius], [reach, 0]] };
}

function buildParts() {
  const palette = createStudioMaterialPalette();
  const result = new Map<string, BuiltPartObject>();
  const add = (id: string, geometry: THREE.BufferGeometry) => {
    result.set(id, buildPanelPart(id, geometry, palette.matteWhite, palette.edge));
  };
  for (const [id, inner] of [[leftId, 1], [rightId, -1]] as const) {
    const outer = inner === 1 ? -1 : 1;
    const holes: PanelBore[] = bolts.filter(({ side }) => side === outer).flatMap(({ y, z }): PanelBore[] => [
      {
        mouth: [outer * halfPanel, y - height / 2, z], axis: 'x', side: outer,
        profile: [[0, 0.0067], [0.0043, 0.0067], [0.0043, 0.004], [panel, 0.004]],
      },
      { mouth: [inner * halfPanel, y - height / 2, z], axis: 'x', side: inner, profile: [[0, 0.004]] },
    ]);
    for (const dowel of dowels.filter(({ side }) => side === outer)) {
      holes.push(bore([inner * halfPanel, dowel.y - height / 2, dowel.z], inner, 0.0045, 0.0145));
    }
    for (const pinY of pegRows) {
      for (const z of pegZs) {
        holes.push(bore([inner * halfPanel, pinY - height / 2, z], inner, 0.0032, 0.0085));
      }
    }
    // The bottom 55 mm stops short of the wall to clear a skirting board.
    const relief = 0.055;
    const upper = createPanelGeometry(grooveProfile(inner), height - relief,
      holes.filter(h => h.mouth[1] >= relief - height / 2).map(h => ({
        ...h, mouth: [h.mouth[0], h.mouth[1] - relief / 2, h.mouth[2]],
      }))).translate(0, relief / 2, 0);
    const lowerCenter = (relief - height) / 2;
    const setback = 0.025;
    const lower = createPanelGeometry(rectangularOutline(panel, depth - setback), relief,
      holes.filter(h => h.mouth[1] < relief - height / 2).map(h => ({
        ...h, mouth: [h.mouth[0], h.mouth[1] - lowerCenter, h.mouth[2] - setback / 2],
      }))).translate(0, lowerCenter, setback / 2);
    add(id, mergeGeometries([upper, lower]));
    upper.dispose();
    lower.dispose();
  }
  const rotation = new THREE.Euler(0, 0, Math.PI / 2);
  const screwReceivers = (key: string, y: number, z: number) => bolts
    .filter((bolt) => bolt.key === key)
    .map(({ side, y: py, z: pz }) => bore([side * insideX, py - y, pz - z], side, 0.004, 0.029));
  const dowelReceivers = (key: string, y: number, z: number) => dowels
    .filter((dowel) => dowel.key === key)
    .map(({ side, y: py, z: pz }) => bore([side * insideX, py - y, pz - z], side, 0.0045, 0.0145));
  add(bottomId, createPanelGeometry(grooveProfile(1), insideX * 2, [
    ...screwReceivers('bottom', bottomY, 0),
    ...dowelReceivers('base', bottomY, 0),
  ], { rotation }));
  add(topId, createPanelGeometry(grooveProfile(-1), insideX * 2, screwReceivers('top', topY, 0), { rotation }));
  add(fixedId, createPanelGeometry(rectangularOutline(insideX * 2, shelfDepth), panel, screwReceivers('fixed', fixedY, shelfZ)));
  add(kickId, createPanelGeometry(rectangularOutline(insideX * 2, panel), kickY * 2, dowelReceivers('kick', kickY, kickZ)));
  add(backId, new THREE.BoxGeometry(backWidth, backTop - backBottom, 0.0035));

  for (const { id, pegs } of shelves) {
    add(id, new THREE.BoxGeometry(insideX * 2 - 0.002, panel, shelfDepth));
    for (const peg of pegs) {
      result.set(peg.id, finalizeBuiltPart(peg.id, createDowelGroup(palette.metal, palette.edge, 0.016, pegRadius), false));
    }
  }
  for (const { id } of bolts) {
    result.set(id, finalizeBuiltPart(id, buildCamFastener(palette, 0.042), false));
  }
  for (const { id } of dowels) {
    result.set(id, finalizeBuiltPart(id, createDowelGroup(palette.dowel, palette.edge, 0.028), false, true));
  }
  return result;
}

export const billyModel: FurnitureModelDefinition = {
  meta: {
    id: 'billy', series: 'BILLY', cnName: '毕利 书架', articleNumber: '005.220.47',
    subtitle: '哑光白 · 六格书架 · 四块活动搁板', category: 'shelf', categoryLabel: '书架与搁架',
    dimensions: '80 × 28 × 202 cm', materialSummary: '哑光白饰面 · 薄背板 · 金属层板托钉',
    difficulty: '进阶', estimatedMinutes: 40, partCount: boards.length, hardwareCount: parts.length - boards.length,
    tagline: '高挑柜身收起背板和踢脚线，四块活动搁板与固定中层板分出六格。',
    swatchHex: '#F3F1EB', floorRingRadius: 0.56,
    defaultCameraPos: guidePosition, defaultCameraTarget: guideTarget,
    heroCameraPos: [2.38, 1.45, 3.12], heroCameraTarget: [0, 1.00, 0],
  },
  parts, steps, buildTasks, buildParts,
};
