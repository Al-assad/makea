import * as THREE from 'three';
import { createStudioMaterialPalette, finalizeBuiltPart } from '../three/materials';
import type { BuildTask, BuiltPartObject, FurnitureModelDefinition, PartSpec, StepSpec, Vec3 } from '../types/furniture';
import { buildCamFastener, buildPanelPart, createPanelGeometry, rectangularOutline, type PanelBore } from './lack';

const width = 0.360;
const depth = 0.580;
const height = 0.700;
const panel = 0.016;
const bay = width - 2 * panel;
const sideX = (width - panel) / 2;
const sideHeight = height - 2 * panel;
const front = depth / 2;
const backThickness = 0.006;
const backId = 'alex-back';
const bottomId = 'alex-bottom';
const topId = 'alex-top';
const sideIds = ['alex-left', 'alex-right'];
const drawers = [0.139, 0.139, 0.139, 0.112, 0.112].map((h, index, heights) => {
  const lower = panel + 0.005 + heights.slice(0, index).reduce((sum, previous) => sum + previous + 0.0045, 0);
  return { id: `alex-drawer-${index + 1}`, index, h, lower, y: lower + h / 2 };
});
const railDepth = 0.470;
const railZ = 0.002;
const railHeight = 0.009;
const railY = 0.026;
const boltLength = 0.038;
const boltHeadInset = 0.0021;
const screws = [
  { id: 'alex-screw-bottom-left', dir: -1, side: -1, z: 0 },
  { id: 'alex-screw-bottom-right', dir: -1, side: 1, z: 0 },
  { id: 'alex-screw-top-left', dir: 1, side: -1, z: 0 },
  { id: 'alex-screw-top-right', dir: 1, side: 1, z: 0 },
];
const screwIds = screws.map(({ id }) => id);

type PanelSpec = Pick<PartSpec, 'id' | 'name' | 'enName' | 'dimensions' | 'stepIndex' | 'assembledPos' | 'explodeOffset' | 'approachOffset' | 'tip' | 'disassembleTip'> & Pick<Partial<PartSpec>, 'buildRotationSteps' | 'buildRotateAxis' | 'iconKind'>;
const shell: PanelSpec[] = [
  {
    id: bottomId, name: '柜体底板', enName: 'Cabinet bottom', dimensions: '360 × 580 × 16 mm', stepIndex: 0,
    assembledPos: [0, panel / 2, 0], explodeOffset: [0, -0.135, 0], approachOffset: [0, 0, -0.095],
    tip: '先铺保护垫，底板的沉孔朝外，左右边对准两片侧板。',
    disassembleTip: '卸下外框后，把底板平放在垫布上，保留原先的前后标记。',
    buildRotationSteps: 2, buildRotateAxis: 'x',
  },
  ...sideIds.map((id, i): PanelSpec => {
    const side = i === 0 ? -1 : 1;
    return {
      id, name: i === 0 ? '左侧板（带滑轨）' : '右侧板（带滑轨）', enName: i === 0 ? 'Left side with rails' : 'Right side with rails',
      dimensions: '668 × 580 × 16 mm', stepIndex: 0, assembledPos: [side * sideX, height / 2, 0],
      explodeOffset: [side * 0.2, 0, 0], approachOffset: [side * 0.135, 0, 0],
      tip: '把五道滑轨转到柜内，抽屉入口都朝向正前方。',
      disassembleTip: '扶住侧板再分开接缝，包好滑轨尖端以免刮到饰面。',
      buildRotationSteps: i === 0 ? 2 : 0, buildRotateAxis: 'y',
    };
  }),
  {
    id: backId, name: '柜体背板', enName: 'Cabinet back', dimensions: '328 × 668 × 6 mm', stepIndex: 1,
    assembledPos: [0, height / 2, -front + backThickness / 2], explodeOffset: [0, 0, -0.20], approachOffset: [0, 0, -0.15],
    tip: '把背板置于两侧板之间，四边贴齐再盖顶板。',
    disassembleTip: '卸下顶板后托住背板，从后方平直移开。',
    iconKind: 'back-panel',
  },
  {
    id: topId, name: '柜体顶板', enName: 'Cabinet top', dimensions: '360 × 580 × 16 mm', stepIndex: 1,
    assembledPos: [0, height - panel / 2, 0], explodeOffset: [0, 0.15, 0], approachOffset: [0, 0.12, 0],
    tip: '让顶板两孔对准侧板端面孔，两侧按平，检查背板也已贴合。',
    disassembleTip: '顶底螺丝全部卸下后，两手平抬顶板并护好四角。',
    buildRotationSteps: 2, buildRotateAxis: 'x',
  },
];

const drawerName = (index: number) => `${['最下层', '下数第二层', '中层', '上数第二层', '最上层'][index]}${index < 3 ? '深抽屉' : '浅抽屉'}`;
const parts: PartSpec[] = [
  ...shell.map((spec): PartSpec => ({
    category: 'panel', material: '暖灰饰面板', assembledRot: [0, 0, 0], iconKind: 'panel', ...spec,
  })),
  ...screws.map(({ id, dir, side, z }): PartSpec => ({
    id, name: `${dir === -1 ? '底部' : '顶部'}${side === -1 ? '左' : '右'}偏心锁扣`,
    enName: `${dir === -1 ? 'Bottom' : 'Top'} ${side === -1 ? 'left' : 'right'} frame screw`, ikeaCode: '#118331',
    category: 'hardware', dimensions: 'Ø 12 mm 偏心锁扣', material: '镀锌钢', stepIndex: 1,
    assembledPos: [side * sideX, dir === -1 ? boltHeadInset : height - boltHeadInset, z],
    assembledRot: [dir === -1 ? 0 : Math.PI, 0, 0],
    explodeOffset: [side * 0.035, dir * 0.13, 0], approachOffset: [0, dir * 0.09, 0],
    screwAxis: 'y', trayGroup: 'alex-screws', iconKind: 'screw',
    tip: '让偏心轮的箭头朝向连接销，再转到止位。',
    disassembleTip: '在软垫上扶稳柜体，回转顶底偏心轮后再分开板件。',
  })),
  ...drawers.map(({ id, index, h, y }): PartSpec => ({
    id, name: drawerName(index), enName: `${index < 3 ? 'Deep' : 'Shallow'} drawer ${index + 1}`,
    category: 'panel', dimensions: `324 × 532 × ${h * 1000} mm`,
    material: '暖灰前板 · 白色侧帮 · 金属导轨', stepIndex: index + 2,
    assembledPos: [0, y, 0], assembledRot: [0, 0, 0],
    explodeOffset: [0, index * 0.017, 0.32 + index * 0.112], approachOffset: [0, 0, 0.42],
    iconKind: 'panel',
    tip: '托平抽屉，让左右导轨同时入槽，再顺着滑轨慢慢推回。',
    disassembleTip: '清空抽屉后平拉至止挡，松开两侧卡点，托住抽屉整体抽出。',
  })),
];

const steps: StepSpec[] = [
  {
    index: 0, title: '搭起底板和两侧滑轨', disassembleTitle: '放平侧板并收好底板',
    description: '底板落在工作垫上，左右侧板带轨的一面朝内。先保持两侧竖直。',
    disassembleDescription: '确认上盖和五金已取下，扶住两侧分开板件，包好金属滑轨。',
    tip: '同一高度的左右滑轨应平行，两侧的轨口都朝前。',
    partIds: [bottomId, ...sideIds], hardwareSummary: '底板 × 1 · 带轨侧板 × 2',
    cameraPos: [1.09, 0.83, 1.31], cameraTarget: [0, 0.32, 0],
  },
  {
    index: 1, title: '合上背板与顶板，扣紧偏心轮', disassembleTitle: '释放偏心轮，卸下顶板和背板',
    description: '推齐背板和顶板，确认对角线后，分别转紧顶部和底部的两枚偏心轮。',
    disassembleDescription: '释放顶底偏心轮并装袋。抬走顶板后，托住背板从柜后平移取出。',
    tip: '需要翻到柜底操作时，请用软垫保护前沿并扶稳整个框架。',
    partIds: [backId, topId, ...screwIds.slice(2), ...screwIds.slice(0, 2)], hardwareSummary: '背板 × 1 · 顶板 × 1 · #118331 × 4',
    cameraPos: [1.08, 1.07, 1.33], cameraTarget: [0, 0.39, 0.015], usesAllenKey: true,
  },
  ...drawers.map(({ id, index, y }): StepSpec => ({
    index: index + 2, title: `滑入${drawerName(index)}`, disassembleTitle: `抽出${drawerName(index)}`,
    description: `托住${drawerName(index)}底面，让两侧导轨同时接入对应层，再推到面板齐平。`,
    disassembleDescription: '清空后平拉到止挡，松开左右卡点，双手托住抽屉抽离柜体。',
    tip: index < 3 ? '深抽屉推入前要托住后端。阻力不均时，两边退出一起重试。' : '浅抽屉只接最上两层滑轨。装好后试拉一次，检查闭合缝匀称。',
    partIds: [id], hardwareSummary: index < 3 ? '深抽屉 × 1' : '浅抽屉 × 1',
    cameraPos: [0.94, 0.82 + index * 0.06, 1.42], cameraTarget: [0, 0.17 + y * 0.4, 0.17],
  })),
];

const buildTasks: BuildTask[] = [
  { id: 'alex-fit-bottom', interaction: 'snap', label: '放置底板', sublabel: '沉孔对准柜底外侧', partIds: [bottomId], primaryPartId: bottomId, needsAlignment: true },
  { id: 'alex-fit-sides', interaction: 'snap', label: '对齐带轨侧板', sublabel: '十道滑轨面向柜内', partIds: sideIds, primaryPartId: sideIds[0], needsAlignment: true },
  { id: 'alex-close-cabinet', interaction: 'snap', label: '合上顶板与背板', sublabel: '让顶板沉孔朝上，背板板边贴齐', partIds: [topId, backId], primaryPartId: topId, needsAlignment: true },
  { id: 'alex-tighten-shell', interaction: 'cam-lock', label: '转紧柜体偏心轮', sublabel: '转动偏心轮锁紧顶部与底部', partIds: screwIds, primaryPartId: screwIds[2], needsAlignment: false, hardwareHint: '#118331 × 4' },
  ...drawers.map(({ index, id }): BuildTask => ({
    id: `alex-slide-${index + 1}`, interaction: 'slide-track', label: `装${drawerName(index)}`, sublabel: '让两侧导轨同步入槽',
    partIds: [id], primaryPartId: id, needsAlignment: false,
  })),
];

function drawerFace(h: number): THREE.BufferGeometry {
  const half = 0.162;
  const bottom = -h / 2;
  const top = h / 2;
  const profile = new THREE.Shape();
  profile.moveTo(-half, bottom);
  profile.lineTo(half, bottom);
  profile.lineTo(half, top);
  profile.lineTo(0.096, top);
  profile.bezierCurveTo(0.072, top, 0.074, top - 0.022, 0.049, top - 0.022);
  profile.lineTo(-0.049, top - 0.022);
  profile.bezierCurveTo(-0.074, top - 0.022, -0.072, top, -0.096, top);
  profile.lineTo(-half, top);
  profile.closePath();
  const geometry = new THREE.ExtrudeGeometry(profile, { depth: panel, bevelEnabled: false, curveSegments: 18 });
  geometry.translate(0, 0, front - panel);
  return geometry;
}

function addBox(
  group: BuiltPartObject,
  size: Vec3,
  at: Vec3,
  material: THREE.MeshStandardMaterial,
  edge: THREE.LineBasicMaterial,
) {
  const geometry = new THREE.BoxGeometry(...size);
  const mesh = new THREE.Mesh(geometry, material.clone());
  mesh.position.set(...at);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  const outline = new THREE.LineSegments(new THREE.EdgesGeometry(geometry), edge.clone());
  outline.position.copy(mesh.position);
  group.group.add(mesh, outline);
  group.meshes.push(mesh);
  group.edges.push(outline);
}

function buildParts() {
  const palette = createStudioMaterialPalette();
  const result = new Map<string, BuiltPartObject>();
  const buildShellPanel = (id: string, w: number, h: number, d: number, bores: PanelBore[] = []) =>
    buildPanelPart(id, createPanelGeometry(rectangularOutline(w, d), h, bores), palette.matteWarmGrey, palette.edge);

  for (const [id, sign] of [[bottomId, -1], [topId, 1]] as const) {
    const bores = [-sideX, sideX].flatMap((x): PanelBore[] => [
      { mouth: [x, sign * panel / 2, 0], axis: 'y', side: sign, profile: [[0, 0.0066], [0.0043, 0.0066], [0.0043, 0.004], [panel, 0.004]] },
      { mouth: [x, -sign * panel / 2, 0], axis: 'y', side: sign === 1 ? -1 : 1, profile: [[0, 0.004]] },
    ]);
    result.set(id, buildShellPanel(id, width, panel, depth, bores));
  }
  for (const [i, id] of sideIds.entries()) {
    const bores = [-1, 1].map((sign): PanelBore => ({
      mouth: [0, sign * sideHeight / 2, 0], axis: 'y', side: sign === 1 ? 1 : -1,
      profile: [[0, 0.004], [0.027, 0.004], [0.027, 0]],
    }));
    const side = buildShellPanel(id, panel, sideHeight, depth, bores);
    const relativeX = (i === 0 ? 1 : -1) * (panel / 2 + 0.0045);
    for (const { lower } of drawers) {
      addBox(side, [0.009, railHeight, railDepth], [relativeX, lower + railY - height / 2, railZ], palette.metal, palette.edge);
    }
    result.set(id, finalizeBuiltPart(id, side, true));
  }
  result.set(backId, buildShellPanel(backId, bay, sideHeight, backThickness));
  for (const { id, y, h, lower } of drawers) {
    const face = buildPanelPart(id, drawerFace(h), palette.matteWarmGrey, palette.edge);
    const floorY = lower - y + 0.013;
    const wallHeight = h - 0.037;
    const wallY = floorY + 0.003 + wallHeight / 2;
    const bodyFront = front - panel;
    const bodyBack = -0.248;
    const bodyDepth = bodyFront - bodyBack;
    const bodyCenterZ = (bodyFront + bodyBack) / 2;
    for (const sign of [-1, 1]) {
      addBox(face, [0.012, wallHeight, bodyDepth], [sign * 0.143, wallY, bodyCenterZ], palette.matteWhite, palette.edge);
      addBox(face, [0.006, railHeight - 0.002, railDepth - 0.02], [sign * 0.152, lower - y + railY, railZ], palette.metal, palette.edge);
    }
    addBox(face, [0.298, 0.006, bodyDepth], [0, floorY, bodyCenterZ], palette.matteWhite, palette.edge);
    addBox(face, [0.274, wallHeight, 0.010], [0, wallY, bodyBack + 0.005], palette.matteWhite, palette.edge);
    result.set(id, finalizeBuiltPart(id, face, true));
  }
  for (const { id } of screws) {
    result.set(id, finalizeBuiltPart(id, buildCamFastener(palette, boltLength), false));
  }
  return result;
}

export const alexModel: FurnitureModelDefinition = {
  meta: {
    id: 'alex', series: 'ALEX', cnName: '阿来斯 五抽屉柜', articleNumber: '104.735.48',
    subtitle: '暖灰 · 弧形扣手与五道滑轨', category: 'storage', categoryLabel: '抽屉柜',
    dimensions: '36 × 58 × 70 cm', materialSummary: '暖灰饰面 · 白色抽帮 · 金属滑轨',
    difficulty: '适中', estimatedMinutes: 30, partCount: 10, hardwareCount: 4,
    tagline: '两浅三深五只抽屉，以一条弧形扣手收住每张暖灰面板。',
    swatchHex: '#D9D5CB', floorRingRadius: 0.48,
    defaultCameraPos: [1.18, 0.88, 1.38], defaultCameraTarget: [0, 0.34, 0.04],
    heroCameraPos: [1.26, 0.9, 1.54], heroCameraTarget: [0, 0.35, 0.04],
  },
  parts, steps, buildTasks, buildParts,
};
