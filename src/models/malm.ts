import * as THREE from 'three';
import {
  createCamLockGroup, createDowelGroup, createHexScrewGroup, createBeveledBoard, createStudioMaterialPalette, finalizeBuiltPart,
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

import { createPanelGeometry, rectangularOutline, type PanelBore } from './lack';

const width = 0.8;
const depth = 0.48;
const height = 1;
const sideT = 0.019;
const topT = 0.023;
const sideHeight = height - topT;
const inner = width - 2 * sideT;
const front = depth / 2;
const faceT = 0.022;
const shellDepth = depth - faceT;
const shellZ = -faceT / 2;
const sideX = (width - sideT) / 2;
const view: Vec3 = [1.68, 1.35, 2.15];
const target: Vec3 = [0, 0.48, 0.02];
const rearView: Vec3 = [-1.55, 1.35, -1.9];
const drawerH = 0.212;
const drawerBottoms = [0.078, 0.303, 0.528, 0.753];
const dowelZ = [-0.095, 0.105];
const cams = [0.102, 0.95];
const camZ = [-0.148, 0.148];

const bottom = part('malm-bottom', '柜体底板', 'Bottom panel', 'frame', [inner, 0.019, 0.429], '仿白色橡木贴面',
  [0, 0.0735, -0.0055], [0, 0.09, 0.08], () => [board([inner, 0.019, 0.429], 'oak')]);
const kick = part('malm-kick', '齐平踢脚板', 'Flush plinth', 'frame', [0.794, 0.075, faceT], '仿白色橡木贴面',
  [0, 0.0375, front - faceT / 2], [0, 0, 0.12], () => [board([0.794, 0.075, faceT], 'oak')]);
const sideIds = sides.map((side, i) => part('malm-side-' + i, side < 0 ? '左柜体侧板' : '右柜体侧板', 'Cabinet side',
  'frame', [sideT, sideHeight, shellDepth], '仿白色橡木贴面', [side * sideX, sideHeight / 2, shellZ], [side * 0.17, 0, 0], () => {
    const inward = -side as -1 | 1;
    const bores: PanelBore[] = [
      ...dowelZ.map((z): PanelBore => ({
        mouth: [0, sideHeight / 2, z - shellZ], axis: 'y', side: 1,
        profile: [[0, 0.0041], [0.014, 0.0041], [0.014, 0]],
      })),
      ...cams.flatMap((y) => camZ.map((z): PanelBore => ({
        mouth: [inward * sideT / 2, y - sideHeight / 2, z - shellZ], axis: 'x', side: inward,
        profile: [[0, 0.00665], [0.009, 0.00665], [0.009, 0]],
      }))),
    ];
    const body = createPanelGeometry(rectangularOutline(sideHeight, shellDepth), sideT, bores, {
      rotation: new THREE.Euler(0, 0, -Math.PI / 2),
    });
    // Two slim lips leave a clear slot around the sliding fibreboard back.
    const guides = [-0.235, -0.223].map((z) =>
      board([0.006, sideHeight - 0.085, 0.003], 'oak',
        [inward * (sideT / 2 + 0.003), 0.041, z - shellZ], 0.0003));
    return [piece(body, 'oak'), ...guides];
  }));
stage([bottom, kick], '摆好底板与齐平踢脚', '踢脚板前缘与抽屉面齐平，只在顶部留下细接缝。', '托住底板并向前退出踢脚。', 'snap', view, target);
for (const id of sideIds) stage([id], '对位柜体侧板', '偏心轮孔和背板槽朝内，侧板沿底板边缘靠拢。', '松开偏心轮后扶稳侧板，沿侧向退出。', 'snap', view, target);

const braces = [0.14, 0.49, 0.91].map((y, i) => part('malm-brace-' + i, '背部横向加固条 ' + (i + 1), 'Rear cross rail',
  'rail', [inner - 0.014, 0.038, 0.018], '仿白色橡木贴面',
  [0, y, -0.209], [0, 0, -0.11], () => [board([inner - 0.014, 0.038, 0.018], 'oak')]));
stage(braces, '装入后方三根横档', '让横档贴住柜背内侧的止口，背板槽保持畅通。', '逐根托住横档，再从后方退出。', 'snap', rearView, target);

const gripRails = drawerBottoms.map((lower, i) => part(
  'malm-grip-rail-' + i, '抠手凹槽内隔条 ' + (i + 1), 'Recessed grip rail',
  'rail', [inner, 0.010, 0.009], '深色橡木饰面',
  [0, lower + 0.218, front - 0.019 - 0.0045], [0, 0, 0.12],
  () => [board([inner, 0.010, 0.009], 'walnut')],
));
stage(gripRails, '装入四条抠手内隔条', '隔条前缘退到抽屉正面后方 19 毫米，留出通长抠手暗槽。', '抽出抽屉后，从前方逐条卸下隔条。', 'snap', view, target);

const dowels = sides.flatMap((side, i) => dowelZ.map((z, j) => part('malm-dowel-' + i + '-' + j,
  '顶板定位木销', 'Top locating dowel', 'hardware', [0.008, 0.026, 0.008], '槽纹木销',
  [side * sideX, sideHeight, z], [0, 0.095, 0],
  ({ dowel, edge }) => createDowelGroup(dowel, edge, 0.025, 0.00395), { ikeaCode: '#101350', screwAxis: 'y' })));
stage(dowels, '敲入顶板定位木销', '沿竖向轻敲三次，让半截销体留在侧板上方。', '抬走顶板后顺着孔轴拔出木销。', 'tap-hammer', view, [0, 0.9, 0]);

const back = part('malm-back', '薄纤维背板', 'Sliding back', 'panel', [inner - 0.0008, 0.893, 0.005], '纤维板',
  [0, 0.5295, -0.229], [0, 0.43, 0], () => [board([inner - 0.0008, 0.893, 0.005], 'birchLight', origin, 0.00035)]);
stage([back], '滑入薄背板', '从上方把背板两边同时送进竖槽，平推到下方止口。', '打开顶盖后沿两道竖槽向上抽出。', 'slide-track', rearView, target);
const top = part('malm-top', '厚顶板', 'Thick cabinet top', 'panel', [width, topT, depth], '仿白色橡木贴面',
  [0, height - topT / 2, 0], [0, 0.15, 0], () => {
    const bores: PanelBore[] = sides.flatMap((side) => dowelZ.map((z) => ({
      mouth: [side * sideX, -topT / 2, z], axis: 'y', side: -1,
      profile: [[0, 0.00415], [0.013, 0.00415], [0.013, 0]],
    })));
    return [piece(createPanelGeometry(rectangularOutline(width, depth), topT, bores), 'oak')];
  });
stage([top], '压合柜体顶板', '平抬顶板，让四枚木销同时进入底面的定位孔。', '解开上方偏心轮后平抬顶板。', 'snap', view, [0, 0.88, 0]);
const locks = sides.flatMap((side, i) => cams.flatMap((y, k) => camZ.map((z, j) => part(
  'malm-cam-' + i + '-' + k + '-' + j, '#118331 偏心轮', 'Eccentric cam lock',
  'hardware', [0.013, 0.013, 0.013], '镀锌钢', [side * inner / 2, y, z], [-side * 0.08, 0, 0],
  ({ metal, socket, edge }) => createCamLockGroup(metal, socket, edge, 0.0065),
  { rotation: [0, 0, side * Math.PI / 2], screwAxis: 'x', ikeaCode: '#118331' },
))));
stage(locks, '转紧柜内偏心轮', '让箭头朝连接销，转动半圈至止位。', '逆向回转半圈，释放侧板和顶底部连接。', 'cam-lock', view, target);

function drawerFace(): THREE.BufferGeometry {
  const profile = new THREE.Shape();
  profile.moveTo(0, -drawerH / 2);
  profile.lineTo(faceT, -drawerH / 2);
  profile.lineTo(faceT, drawerH / 2 - 0.006);
  profile.lineTo(faceT - 0.006, drawerH / 2 - 0.004);
  profile.lineTo(0, drawerH / 2);
  profile.closePath();
  const geometry = new THREE.ExtrudeGeometry(profile, { depth: 0.792, bevelEnabled: false });
  geometry.rotateY(-Math.PI / 2);
  geometry.translate(0.396, 0, front - faceT);
  return geometry;
}

for (const [i, lower] of drawerBottoms.entries()) {
  const label = '第 ' + (i + 1) + ' 层';
  const aim: Vec3 = [0, lower + 0.10, 0.03];
  const railY = lower + 0.040;
  const railIds = sides.map((side, j) => part('malm-rail-' + i + '-' + j, label + '滚轮导轨', 'Cabinet roller runner',
    'rail', [0.012, 0.021, 0.39], '镀锌钢、塑料滚轮', [side * (inner / 2 - 0.005), railY, 0.004],
    [-side * 0.10, 0, 0], () => [
      board([0.003, 0.019, 0.39], 'metal', [side * 0.0034, 0, 0], 0.0003),
      board([0.009, 0.003, 0.39], 'metal', [-side * 0.0026, -0.008, 0], 0.0003),
      piece(new THREE.CylinderGeometry(0.0075, 0.0075, 0.003, 16).rotateZ(Math.PI / 2), 'plasticLight', [-side * 0.002, 0, 0.183]),
    ]));
  stage(railIds, '摆正' + label + '两道导轨', '滚轮朝向柜口，左右导轨保持平行。', '卸下螺丝后，双手取下左右导轨。', 'snap', view, aim);
  const screws = sides.flatMap((side, j) => [-0.128, 0.127].map((z, k) => part('malm-rail-screw-' + i + '-' + j + '-' + k,
    '导轨锁紧螺丝', 'Runner retaining screw', 'hardware', [0.009, 0.008, 0.008], '镀锌钢', [side * (inner / 2 - 0.0037), railY + 0.004, z],
    [-side * 0.08, 0, 0], ({ metal, socket, edge }) => createHexScrewGroup(0.008, metal, socket, edge, 0.00315),
    { rotation: [0, 0, -side * Math.PI / 2], screwAxis: 'x' })));
  stage(screws, '拧紧' + label + '导轨螺丝', '先让各枚螺丝吃牙，检查同高后再锁紧。', '沿侧板法线退出螺丝，保持导轨不变形。', 'screw', view, aim);

  const drawer = part('malm-drawer-' + i, label + '无拉手抽屉', 'Handleless full-width drawer', 'panel',
    [0.792, drawerH, 0.422], '仿白色橡木前板、浅桦木底、金属抽轨', [0, lower + drawerH / 2, 0],
    [0, 0, 0.42], () => {
      const floor = -drawerH / 2 + 0.022;
      const wallY = floor + 0.058;
      const bodyDepth = 0.40;
      return [
        piece(drawerFace(), 'oak'),
        board([0.700, 0.006, bodyDepth], 'birchLight', [0, floor, 0.018]),
        board([0.700, 0.110, 0.012], 'oak', [0, wallY, -0.177]),
        ...sides.flatMap((side) => [
          board([0.012, 0.110, bodyDepth], 'oak', [side * 0.356, wallY, 0.018]),
          board([0.005, 0.008, 0.376], 'metal', [side * 0.3665, -drawerH / 2 + 0.048, 0.002], 0.0004),
        ]),
      ];
    });
  stage([drawer], '推入' + label + '抽屉', '托平抽屉，让两侧轨道同时接住滚轮，再向后送入。', '清空抽屉，平拉到止挡后托起取出。', 'slide-track', view, aim);
}

export const malmModel: FurnitureModelDefinition = {
  meta: {
    id: 'malm', series: 'MALM', cnName: '马尔姆 四斗抽屉柜', articleNumber: '903.546.62',
    subtitle: '仿白色橡木 · 四只斜切扣手抽屉', category: 'storage', categoryLabel: '储物',
    dimensions: '80 × 48 × 100 cm', materialSummary: '仿白色橡木贴面、浅色桦木底、金属滚轮轨道',
    difficulty: '进阶', estimatedMinutes: 75, partCount: definitions.length,
    hardwareCount: definitions.filter(({ spec }) => spec.category === 'hardware').length,
    tagline: '沿四条细缝找出斜切扣手，再把四只满宽抽屉逐一滑入滚轮轨道。',
    swatchHex: '#D3B692', floorRingRadius: 0.62, defaultCameraPos: view, defaultCameraTarget: target,
    heroCameraPos: [1.46, 1.22, 1.96], heroCameraTarget: target,
    ikeaUrl: 'https://www.ikea.cn/cn/zh/p/malm-ma-er-mu-si-dou-chou-ti-gui-bai-se-xiang-mu-tie-mian-90354662/',
  },
  parts: definitions.map(({ spec }) => spec), steps, buildTasks, buildParts,
};
