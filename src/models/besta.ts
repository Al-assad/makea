import * as THREE from 'three';
import {
  createCamLockGroup, createDowelGroup, createBeveledBoard, createStudioMaterialPalette, finalizeBuiltPart,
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

const width = 1.8;
const depth = 0.4;
const height = 0.38;
const padH = 0.009;
const horizontalT = 0.030;
const wallT = 0.019;
const bottomY = padH + horizontalT;
const ceilingY = height - horizontalT;
const wallH = ceilingY - bottomY;
const wallY = (bottomY + ceilingY) / 2;
const inner = width - 2 * wallT;
const bayW = (inner - 2 * wallT) / 3;
const bayPitch = bayW + wallT;
const wallXs = [-(width - wallT) / 2, -bayPitch / 2, bayPitch / 2, (width - wallT) / 2];
const view: Vec3 = [2.28, 1.13, 3.55];
const target: Vec3 = [0, 0.19, 0];
const rearView: Vec3 = [-2.34, 1.20, -3.4];
const dowelZ = [-0.115, 0.105];
const holeZ = [-0.133, 0.129];
const camY = [bottomY + 0.020, ceilingY - 0.020];
const camRadius = 0.0065;
const topSlotHalfWidth = 0.087;
const topSlotFront = -0.168;
const rearPanelZ = -0.185;
const cableHalfWidth = 0.079;
const cableHeight = 0.024;

const pads = [-0.863, -bayPitch / 2, bayPitch / 2, 0.863].flatMap((x, i) =>
  [-0.160, 0.160].map((z, j) => part(
    'besta-pad-' + i + '-' + j, '深灰圆防滑底脚垫', 'Low anti-slip pad', 'hardware',
    [0.033, padH, 0.033], '深灰橡胶', [x, padH / 2, z], [0, -0.079, 0],
    () => [piece(new THREE.CylinderGeometry(0.0165, 0.015, padH, 28), 'rubber')],
  )));
stage(pads, '扣好八只防滑底脚垫', '四对脚垫沿底板两列排齐，全部贴平。', '托起底板后沿轴取出八只脚垫。', 'click-latch', view, target);

const base = part('besta-bottom', '暖白通长底板', 'Full-length warm white base', 'frame',
  [width, horizontalT, depth], '暖白哑光饰面板', [0, padH + horizontalT / 2, 0], [0, 0.075, 0.12], () => {
    const holes: PanelBore[] = wallXs.flatMap((x) => dowelZ.map((z) => ({
      mouth: [x, horizontalT / 2, z], axis: 'y', side: 1,
      profile: [[0, 0.0042], [0.011, 0.0042], [0.011, 0]],
    })));
    return [piece(createPanelGeometry(rectangularOutline(width, depth), horizontalT, holes), 'matteWhite')];
  });
stage([base], '安放通长底板', '把底板放到四对脚垫上，四列木销孔朝上。', '取出侧板后平抬底板。', 'snap', view, target);

const pegs = wallXs.flatMap((x, i) => dowelZ.map((z, j) => part(
  'besta-peg-' + i + '-' + j, '底板定位木销', 'Bottom locating dowel',
  'hardware', [0.008, 0.020, 0.008], '槽纹木销', [x, bottomY, z], [0, 0.09, 0],
  ({ dowel, edge }) => createDowelGroup(dowel, edge, 0.020, 0.004), { ikeaCode: '#101350', screwAxis: 'y' },
)));
stage(pegs, '敲入八枚定位木销', '沿孔轴轻敲，使木销外露高度一致。', '拿开四块立板后沿孔轴拔出木销。', 'tap-hammer', view, target);

function insideFaces(index: number): readonly (-1 | 1)[] {
  if (index === 0) return [1];
  if (index === 3) return [-1];
  return sides;
}

const walls = wallXs.map((x, i) => {
  const outer = i === 0 || i === 3;
  const wallD = outer ? depth : 0.390;
  const wallZ = (depth - wallD) / 2;
  return part('besta-wall-' + i, outer ? '外框侧板' : '仓间立隔板', outer ? 'Outer side panel' : 'Bay partition',
    'frame', [wallT, wallH, wallD], '暖白哑光饰面板', [x, wallY, wallZ], [i < 2 ? -0.08 : 0.08, 0.12, 0], () => {
      const holes: PanelBore[] = dowelZ.map((z) => ({
        mouth: [0, -wallH / 2, z - wallZ], axis: 'y', side: -1,
        profile: [[0, 0.00415], [0.011, 0.00415], [0.011, 0]],
      }));
      for (const side of insideFaces(i)) {
        for (const z of holeZ) {
          for (let row = 0; row < 9; row++) {
            holes.push({
              mouth: [side * wallT / 2, bottomY + 0.043 + row * 0.028 - wallY, z - wallZ],
              axis: 'x', side, profile: [[0, 0.0019], [0.005, 0.0019], [0.005, 0]],
            });
          }
          for (const y of camY) {
            holes.push({
              mouth: [side * wallT / 2, y - wallY, z - wallZ],
              axis: 'x', side, profile: [[0, camRadius + 0.0002], [0.0075, camRadius + 0.0002], [0.0075, 0]],
            });
          }
        }
      }
      const panel = piece(createPanelGeometry(rectangularOutline(wallH, wallD), wallT, holes, {
        rotation: new THREE.Euler(0, 0, -Math.PI / 2),
      }), 'matteWhite');
      const slots = insideFaces(i).flatMap((side) => [rearPanelZ - 0.004, rearPanelZ + 0.004].map((z) =>
        board([0.005, wallH - 0.022, 0.002], 'matteWhite', [side * (wallT / 2 + 0.0025), 0, z - wallZ], 0.00025)));
      return [panel, ...slots];
    });
});
stage([walls[0], walls[3]], '对位外框侧板', '将两列托孔转向柜内，两块侧板平落在外排木销上。', '解锁后扶稳侧板，沿木销轴提起。', 'snap', view, target);
for (const id of walls.slice(1, 3)) stage([id], '落下仓间立隔板', '内外孔排都保持竖直，立隔板前缘和侧框齐平。', '移开顶板后沿木销轴提起隔板。', 'snap', view, target);

function backGeometry(w: number, h: number, center: boolean): THREE.BufferGeometry {
  const x = w / 2;
  const y = h / 2;
  const outline = new THREE.Shape();
  outline.moveTo(-x, -y);
  if (center) {
    outline.lineTo(-cableHalfWidth, -y);
    outline.lineTo(-cableHalfWidth, -y + cableHeight);
    outline.lineTo(cableHalfWidth, -y + cableHeight);
    outline.lineTo(cableHalfWidth, -y);
  }
  outline.lineTo(x, -y);
  outline.lineTo(x, y);
  outline.lineTo(-x, y);
  outline.closePath();
  return new THREE.ExtrudeGeometry(outline, { depth: 0.005, bevelEnabled: false }).translate(0, 0, -0.0025);
}

const backs = [-1, 0, 1].map((bay) => part(
  'besta-back-' + (bay + 1), bay === 0 ? '中央带矩形穿线口背板' : '暖白侧仓背板', 'Sliding rear panel',
  'panel', [bayW - 0.001, wallH - 0.001, 0.005], '暖白纤维板',
  [bay * bayPitch, wallY, rearPanelZ], [0, 0.30, 0],
  () => [piece(backGeometry(bayW - 0.001, wallH - 0.001, bay === 0), 'matteWhite')],
));
for (const [i, id] of backs.entries()) stage([id], '滑入' + ['左仓', '中仓', '右仓'][i] + '背板',
  i === 1 ? '让正中的矩形开口朝下，再沿两道后槽滑到底。' : '背板两边同时对准导向槽，沿竖直方向送到底。',
  '打开上框，沿后槽向上抽出背板。', 'slide-track', rearView, target);

const top = part('besta-top', '带后缘理线槽的暖白顶板', 'Warm white top with rear cable notch', 'panel',
  [width, horizontalT, depth], '暖白哑光饰面板', [0, height - horizontalT / 2, 0], [0, 0.14, 0], () => {
    const x = width / 2;
    const z = depth / 2;
    const outline: [number, number][] = [
      [-x, -z], [-topSlotHalfWidth, -z], [-topSlotHalfWidth, topSlotFront],
      [topSlotHalfWidth, topSlotFront], [topSlotHalfWidth, -z], [x, -z], [x, z], [-x, z],
    ];
    return [piece(createPanelGeometry(outline, horizontalT), 'matteWhite')];
  });
stage([top], '合上带理线槽的暖白顶板', '顶板前缘和四块立板齐平，长条理线槽朝后、对准中央仓。', '松开上部四角锁扣后平抬顶板。', 'snap', view, target);

const cams = wallXs.flatMap((x, i) => insideFaces(i).flatMap((side) =>
  camY.flatMap((y, j) => holeZ.map((z, k) => part(
    'besta-cam-' + i + '-' + side + '-' + j + '-' + k, '#118331 柜框偏心轮', 'Recessed eccentric cam',
    'hardware', [0.013, 0.013, 0.013], '镀锌钢', [x + side * wallT / 2, y, z], [side * 0.075, 0, 0],
    ({ metal, socket, edge }) => createCamLockGroup(metal, socket, edge, camRadius),
    { rotation: [0, 0, -side * Math.PI / 2], screwAxis: 'x', ikeaCode: '#118331' },
  )))));
stage(cams, '半圈锁紧偏心轮', '由仓内对准角落锁孔，将各枚偏心轮转至止位。', '托住框架，沿反方向回转半圈。', 'cam-lock', view, target);

export const bestaModel: FurnitureModelDefinition = {
  meta: {
    id: 'besta', series: 'BESTÅ', cnName: '贝达 电视柜', articleNumber: '902.945.26',
    subtitle: '暖白哑光 · 三等宽开放格', category: 'storage', categoryLabel: '储物',
    dimensions: '180 × 40 × 38 cm', materialSummary: '暖白哑光饰面板、镀锌偏心轮、深灰橡胶脚垫',
    difficulty: '适中', estimatedMinutes: 45, partCount: definitions.length,
    hardwareCount: definitions.filter(({ spec }) => spec.category === 'hardware').length,
    tagline: '开放三格留出设备位置，中央背板和顶板后缘各有一道理线开口。',
    swatchHex: '#E7E2D8', floorRingRadius: 1.03, defaultCameraPos: view, defaultCameraTarget: target,
    heroCameraPos: [1.86, 0.97, 3.30], heroCameraTarget: target,
    ikeaUrl: 'https://www.ikea.cn/cn/zh/p/90294526/',
  },
  parts: definitions.map(({ spec }) => spec), steps, buildTasks, buildParts,
};
