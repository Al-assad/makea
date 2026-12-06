import * as THREE from 'three';
import { createDowelGroup, createStudioMaterialPalette, finalizeBuiltPart } from '../three/materials';
import type { BuildTask, FurnitureModelDefinition, PartSpec, StepSpec, Vec3 } from '../types/furniture';
import { buildPanelPart, createPanelGeometry, rectangularOutline, type PanelBore } from './lack';

const width = 0.35;
const halfWidth = width / 2;
const thickness = 0.018;
const halfThickness = thickness / 2;
const footHeight = 0.008;
const sideHeight = width - 2 * thickness;
const sideCenter = halfWidth - halfThickness;
const bodyCenter = footHeight + halfWidth;
const lowerSeam = footHeight + thickness;
const upperSeam = lowerSeam + sideHeight;
const backThickness = 0.004;
const backZ = -0.154;
const grooveWidth = 0.005;
const grooveDepth = 0.0055;
const backSize = sideHeight + 0.01;
const pinZ = 0.07;
const bottomId = 'eket-bottom';
const topId = 'eket-top';
const backId = 'eket-back';
const leftId = 'eket-left';
const rightId = 'eket-right';
const sideIds = [leftId, rightId];

const pinGroups = [
  { key: 'bottom', zh: '下', en: 'Lower', y: lowerSeam, step: 1 },
  { key: 'top', zh: '上', en: 'Upper', y: upperSeam, step: 4 },
].map((group) => ({
  ...group,
  pins: [
    { id: `eket-pin-${group.key}-left`, zh: '左', en: 'left', x: -sideCenter },
    { id: `eket-pin-${group.key}-right`, zh: '右', en: 'right', x: sideCenter },
  ],
}));
const lowerPinIds = pinGroups[0].pins.map(({ id }) => id);
const upperPinIds = pinGroups[1].pins.map(({ id }) => id);

const feet = [
  { id: 'eket-foot-fl', zh: '左前', en: 'Front left', x: -0.151, z: 0.151 },
  { id: 'eket-foot-fr', zh: '右前', en: 'Front right', x: 0.151, z: 0.151 },
  { id: 'eket-foot-bl', zh: '左后', en: 'Back left', x: -0.151, z: -0.151 },
  { id: 'eket-foot-br', zh: '右后', en: 'Back right', x: 0.151, z: -0.151 },
];
const footIds = feet.map(({ id }) => id);

const parts: PartSpec[] = [
  ...feet.map(({ id, zh, en, x, z }): PartSpec => ({
    id,
    name: `${zh}调平垫脚`,
    enName: `${en} leveling pad`,
    category: 'hardware',
    dimensions: 'Ø 24 × 8 mm',
    material: '防滑橡胶',
    tip: '平面朝地，四枚垫脚分别对齐底板四角，按压到位。',
    disassembleTip: '如果只移动位置，垫脚可以留在底板上。需要平装时逐枚取下装袋。',
    stepIndex: 0,
    assembledPos: [x, footHeight / 2, z],
    assembledRot: [0, 0, 0],
    explodeOffset: [Math.sign(x) * 0.075, -0.065, Math.sign(z) * 0.075],
    approachOffset: [0, -0.06, 0],
    trayGroup: 'eket-feet',
    iconKind: 'foot',
  })),
  {
    id: bottomId,
    name: '底板',
    enName: 'Bottom panel',
    category: 'panel',
    dimensions: '350 × 350 × 18 mm',
    material: '浅灰绿饰面板',
    tip: '让背板槽朝上并靠后，四角落在垫脚中心。',
    disassembleTip: '在软垫上托起底板。平装时可将四枚脚垫一起收好。',
    stepIndex: 0,
    assembledPos: [0, footHeight + halfThickness, 0],
    assembledRot: [0, 0, 0],
    explodeOffset: [0, -0.033, 0],
    approachOffset: [0, 0.095, 0],
    buildRotationSteps: 2,
    buildRotateAxis: 'x',
    iconKind: 'panel',
  },
  ...pinGroups.flatMap(({ zh: pairZh, en: pairEn, pins, step, y }) =>
    pins.map(({ id, zh, en, x }): PartSpec => ({
      id,
      name: `${zh}${pairZh}定位楔形销`,
      enName: `${pairEn} ${en} wedge pin`,
      ikeaCode: '#139434',
      category: 'hardware',
      dimensions: 'Ø 8.6 × 24 mm',
      material: '浅色工程塑料',
      tip: '销体垂直压入孔内，保留另一端用于定位相邻的板件。',
      disassembleTip: '握住销体顺孔轴轻拔，取不动的留在原孔并加软垫保护。',
      stepIndex: step,
      assembledPos: [x, y, pinZ],
      assembledRot: [0, 0, 0],
      explodeOffset: [Math.sign(x) * 0.09, 0.055, 0.05],
      approachOffset: [0, 0.058, 0],
      trayGroup: 'eket-pins',
      iconKind: 'dowel',
    })),
  ),
  ...[
    { id: leftId, zh: '左', en: 'Left', side: -1 },
    { id: rightId, zh: '右', en: 'Right', side: 1 },
  ].map(({ id, zh, en, side }): PartSpec => ({
    id,
    name: `${zh}侧板`,
    enName: `${en} side panel`,
    category: 'panel',
    dimensions: '314 × 350 × 18 mm',
    material: '浅灰绿饰面板',
    tip: '背板槽朝里、靠后，上下孔要沿销轴对准。',
    disassembleTip: '一手稳住侧板，沿底部定位销轴轻轻上提，避免侧掰。',
    stepIndex: 2,
    assembledPos: [side * sideCenter, bodyCenter, 0],
    assembledRot: [0, 0, 0],
    explodeOffset: [side * 0.18, 0.04, 0],
    approachOffset: [0, 0.115, 0],
    buildRotationSteps: 2,
    buildRotateAxis: 'y',
    iconKind: 'panel',
  })),
  {
    id: backId,
    name: '滑入式背板',
    enName: 'Slide-in back panel',
    category: 'panel',
    dimensions: '324 × 324 × 4 mm',
    material: '哑光白纤维板',
    tip: '先让左右边同时进槽，再匀速下滑到底槽。',
    disassembleTip: '顶板揭开后，在两侧同时施力，沿槽把背板平直抽出。',
    stepIndex: 3,
    assembledPos: [0, bodyCenter, backZ],
    assembledRot: [0, 0, 0],
    explodeOffset: [0, 0.105, -0.175],
    approachOffset: [0, 0.33, 0],
    buildRotationSteps: 1,
    buildRotateAxis: 'x',
    iconKind: 'back-panel',
  },
  {
    id: topId,
    name: '顶板',
    enName: 'Top panel',
    category: 'panel',
    dimensions: '350 × 350 × 18 mm',
    material: '浅灰绿饰面板',
    tip: '背板槽向下，先套住背板上缘，再对准左右上定位销按紧。',
    disassembleTip: '清空柜体后两手抓边均匀上提，松开侧板卡扣，让顶板沿销轴脱开。',
    stepIndex: 5,
    assembledPos: [0, upperSeam + halfThickness, 0],
    assembledRot: [0, 0, 0],
    explodeOffset: [0, 0.17, 0],
    approachOffset: [0, 0.105, 0],
    buildRotationSteps: 2,
    buildRotateAxis: 'x',
    iconKind: 'back-panel',
  },
];

const steps: StepSpec[] = [
  {
    index: 0,
    title: '安放垫脚与底板',
    disassembleTitle: '收好底板与垫脚',
    description: '在平面摆好四枚脚垫，底板槽口朝上、靠后，四角与脚垫对齐。',
    disassembleDescription: '托起底板，用软布单独包住。如需去掉脚垫，将四枚一起收好。',
    tip: '开始前在工作面铺软垫，柜体饰面便不会在转向时被划伤。',
    partIds: [...footIds, bottomId],
    hardwareSummary: '底板 × 1 · 调平垫脚 × 4',
    cameraPos: [0.62, 0.61, 0.77],
    cameraTarget: [0, 0.035, 0],
  },
  {
    index: 1,
    title: '压入底部定位销',
    disassembleTitle: '收好底部定位销',
    description: '将两枚定位销压进底板左右预留孔，均匀留出露头。',
    disassembleDescription: '沿孔轴拔出底板上的两枚销。太紧可原位保留并加保护。',
    tip: '要是销体刚压入就歪斜，拔出重新对正。',
    partIds: lowerPinIds,
    hardwareSummary: '#139434 × 2',
    cameraPos: [0.55, 0.57, 0.69],
    cameraTarget: [0, 0.045, 0.04],
  },
  {
    index: 2,
    title: '立起左右侧板',
    disassembleTitle: '抬离左右侧板',
    description: '把两块侧板的槽口转向柜内、移到后侧，再将底孔压入定位销。',
    disassembleDescription: '先扶稳一块侧板，顺销轴提起移开；另一块同样处理。',
    tip: '两侧背槽应排成一线。方向错了，下一步背板就无法滑入。',
    partIds: sideIds,
    hardwareSummary: '侧板 × 2',
    cameraPos: [0.74, 0.58, 0.94],
    cameraTarget: [0, 0.16, 0],
  },
  {
    index: 3,
    title: '让背板沿槽下滑',
    disassembleTitle: '沿槽抽出背板',
    description: '双手持住背板，把左右边同时送入侧板槽，从上往下推至落入底槽。',
    disassembleDescription: '抓住背板上缘两端，顺着两侧滑槽均匀向上抽出。',
    tip: '背板卡住时先抬高一点，确认两边同时在槽里再下推。',
    partIds: [backId],
    hardwareSummary: '背板 × 1',
    cameraPos: [0.76, 0.72, 1.05],
    cameraTarget: [0, 0.27, -0.09],
  },
  {
    index: 4,
    title: '装上部定位销',
    disassembleTitle: '收好上部定位销',
    description: '各在左右侧板的顶孔内压入一枚定位销，为顶板预留露头。',
    disassembleDescription: '托住侧板，顺孔轴取出两枚上定位销，和底部销分袋。',
    tip: '两枚销露出量应相近，顶板才能平着落下。',
    partIds: upperPinIds,
    hardwareSummary: '#139434 × 2',
    cameraPos: [0.66, 0.79, 0.87],
    cameraTarget: [0, 0.31, 0],
  },
  {
    index: 5,
    title: '盖紧顶板',
    disassembleTitle: '卸下顶板',
    description: '让槽口对准背板上缘，顶板平着放下。对齐两枚定位销后左右轻按，检查接缝。',
    disassembleDescription: '取空柜内物品，稳住柜身，两边均匀上提顶板并垫好饰面。',
    tip: '一侧还有缝就先抬起重对三个连接点，避免敲击饰面。',
    partIds: [topId],
    hardwareSummary: '顶板 × 1',
    cameraPos: [0.75, 0.72, 0.97],
    cameraTarget: [0, 0.22, 0],
  },
];

const buildTasks: BuildTask[] = [
  { id: 'eket-fit-feet', interaction: 'click-latch', label: '摆四枚脚垫', sublabel: '把脚垫放在底板四角', partIds: footIds, primaryPartId: footIds[0], needsAlignment: false },
  { id: 'eket-fit-bottom', interaction: 'snap', label: '定向底板', sublabel: '让背槽朝上、靠后', partIds: [bottomId], primaryPartId: bottomId, needsAlignment: true },
  { id: 'eket-fit-lower-pins', interaction: 'click-latch', label: '压入底部定位销', sublabel: '对准底板左右孔', partIds: lowerPinIds, primaryPartId: lowerPinIds[0], needsAlignment: false, hardwareHint: '#139434 × 2' },
  { id: 'eket-fit-left', interaction: 'snap', label: '装左侧板', sublabel: '把背板槽转到内侧', partIds: [leftId], primaryPartId: leftId, needsAlignment: true },
  { id: 'eket-fit-right', interaction: 'snap', label: '装右侧板', sublabel: '使左右两道槽口相对', partIds: [rightId], primaryPartId: rightId, needsAlignment: true },
  { id: 'eket-slide-back', interaction: 'slide-track', label: '沿槽滑入背板', sublabel: '转正后从上方进入两侧滑槽', partIds: [backId], primaryPartId: backId, needsAlignment: true },
  { id: 'eket-fit-upper-pins', interaction: 'click-latch', label: '压入上部定位销', sublabel: '对准两块侧板的顶孔', partIds: upperPinIds, primaryPartId: upperPinIds[0], needsAlignment: false, hardwareHint: '#139434 × 2' },
  { id: 'eket-fit-top', interaction: 'snap', label: '盖紧顶板', sublabel: '背槽向下，扣住背板上缘', partIds: [topId], primaryPartId: topId, needsAlignment: true },
];

function groovedOutline(innerSide: -1 | 1): [number, number][] {
  const rear = backZ - grooveWidth / 2;
  const front = backZ + grooveWidth / 2;
  const profile: [number, number][] = [
    [-halfThickness, -halfWidth],
    [halfThickness, -halfWidth],
    [halfThickness, rear],
    [halfThickness - grooveDepth, rear],
    [halfThickness - grooveDepth, front],
    [halfThickness, front],
    [halfThickness, halfWidth],
    [-halfThickness, halfWidth],
  ];
  return innerSide === 1 ? profile : profile.map(([x, z]): [number, number] => [-x, z]).reverse();
}

function pinBore(mouth: Vec3, side: -1 | 1): PanelBore {
  return {
    mouth,
    axis: 'y',
    side,
    profile: [[0, 0.00455], [0.0125, 0.00455], [0.0125, 0]],
  };
}

function buildParts() {
  const palette = createStudioMaterialPalette();
  const result = new Map<string, ReturnType<typeof buildPanelPart>>();
  const addPanel = (id: string, geometry: THREE.BufferGeometry, material = palette.matteSage) => {
    result.set(id, buildPanelPart(id, geometry, material, palette.edge));
  };
  const rotation = new THREE.Euler(0, 0, Math.PI / 2);
  for (const [id, side] of [[bottomId, 1], [topId, -1]] as const) {
    const bores = [-sideCenter, sideCenter].map((x) => pinBore([x, side * halfThickness, pinZ], side));
    addPanel(id, createPanelGeometry(groovedOutline(side), width, bores, { rotation }));
  }
  const sideBores = [pinBore([0, -sideHeight / 2, pinZ], -1), pinBore([0, sideHeight / 2, pinZ], 1)];
  addPanel(leftId, createPanelGeometry(groovedOutline(1), sideHeight, sideBores));
  addPanel(rightId, createPanelGeometry(groovedOutline(-1), sideHeight, sideBores));
  addPanel(backId, createPanelGeometry(rectangularOutline(backSize, backThickness), backSize), palette.matteWhite);

  for (const { id } of feet) {
    const pad = new THREE.CylinderGeometry(0.012, 0.011, footHeight, 24);
    result.set(id, buildPanelPart(id, pad, palette.rubber, palette.edge, false));
  }
  for (const { pins } of pinGroups) {
    for (const { id } of pins) {
      const pin = createDowelGroup(palette.plasticLight, palette.edge, 0.024, 0.0043);
      pin.group.scale.x = 0.83;
      const geometry = pin.meshes[0].geometry;
      const position = geometry.getAttribute('position');
      for (let i = 0; i < position.count; i++) {
        const taper = position.getY(i) > 0 ? 0.73 : 1;
        position.setX(i, position.getX(i) * taper);
        position.setZ(i, position.getZ(i) * taper);
      }
      geometry.computeVertexNormals();
      pin.edges[0].geometry.dispose();
      pin.edges[0].geometry = new THREE.EdgesGeometry(geometry, 30);
      result.set(id, finalizeBuiltPart(id, pin, false, true));
    }
  }
  return result;
}

export const eketModel: FurnitureModelDefinition = {
  meta: {
    id: 'eket',
    series: 'EKET',
    cnName: '埃克特 立方体储物柜',
    subtitle: '浅灰绿 · 楔形销与滑入式背板',
    articleNumber: '703.346.04',
    category: 'storage',
    categoryLabel: '储物柜',
    dimensions: '35 × 35 × 35 cm（柜身）',
    materialSummary: '浅灰绿饰面 · 白色背板 · 4 枚定位销 · 4 枚垫脚',
    difficulty: '适中',
    estimatedMinutes: 15,
    partCount: 5,
    hardwareCount: 8,
    tagline: '浅灰绿柜身配一片白色滑入背板，四枚八毫米垫脚撑起柜体。',
    swatchHex: '#C5D2C5',
    floorRingRadius: 0.33,
    defaultCameraPos: [0.72, 0.62, 0.92],
    defaultCameraTarget: [0, 0.175, 0],
    heroCameraPos: [0.63, 0.52, 0.83],
    heroCameraTarget: [0, 0.183, 0],
  },
  parts,
  steps,
  buildTasks,
  buildParts,
};
