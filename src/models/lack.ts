import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  createCamLockGroup,
  createDoubleEndedBoltGroup,
  createHexScrewGroup,
  createRoundedRectShape,
  createStudioMaterialPalette,
  finalizeBuiltPart,
  type StudioMaterialPalette,
} from '../three/materials';
import type {
  BuildTask,
  FurnitureModelDefinition,
  PartSpec,
  StepSpec,
  Vec3,
} from '../types/furniture';

type Outline = [number, number][];
type BoreProfile = [depth: number, radius: number][];

export interface PanelBore {
  mouth: Vec3;
  axis: 'x' | 'y' | 'z';
  side: -1 | 1;
  profile: BoreProfile;
}

export function rectangularOutline(width: number, depth: number): Outline {
  return [
    [-width / 2, -depth / 2],
    [width / 2, -depth / 2],
    [width / 2, depth / 2],
    [-width / 2, depth / 2],
  ];
}

/** Extrude a counterclockwise XZ outline along Y, with optional machined sockets. */
export function createPanelGeometry(
  outline: Outline,
  thickness: number,
  bores: PanelBore[] = [],
  options: { rotation?: THREE.Euler; bevel?: number; faceOutline?: Outline; throughSlot?: Outline } = {},
): THREE.BufferGeometry {
  const half = thickness / 2;
  const { rotation = new THREE.Euler(), bevel = 0, faceOutline = outline, throughSlot } = options;
  const makeRing = (points: Outline, y: number) =>
    points.map(([x, z]) => new THREE.Vector3(x, y, z).applyEuler(rotation));
  const rings = bevel
    ? [
        makeRing(faceOutline, -half),
        makeRing(outline, -half + bevel),
        makeRing(outline, half - bevel),
        makeRing(faceOutline, half),
      ]
    : [makeRing(outline, -half), makeRing(outline, half)];

  const faces = [rings[0], [...rings[rings.length - 1]].reverse()];
  for (let ring = 1; ring < rings.length; ring++) {
    const low = rings[ring - 1];
    const high = rings[ring];
    for (let i = 0; i < outline.length; i++) {
      const next = (i + 1) % outline.length;
      faces.push([low[i], high[i], high[next], low[next]]);
    }
  }

  const slotBottom = throughSlot && makeRing(throughSlot, -half);
  const slotTop = throughSlot && makeRing(throughSlot, half);
  if (slotBottom && slotTop) {
    for (let i = 0; i < slotBottom.length; i++) {
      const next = (i + 1) % slotBottom.length;
      faces.push([slotBottom[i], slotBottom[next], slotTop[next], slotTop[i]]);
    }
  }

  const segments = 24;
  const geometry: THREE.BufferGeometry[] = [];
  const remainingBores = new Set(bores);
  for (const [faceIndex, face] of faces.entries()) {
    const origin = face[0];
    const firstEdge = face[1].clone().sub(origin);
    const lastEdge = face[face.length - 1].clone().sub(origin);
    const normal = new THREE.Vector3();
    for (let i = 0; i < face.length; i++) {
      normal.add(face[i].clone().sub(origin).cross(face[(i + 1) % face.length].clone().sub(origin)));
    }
    normal.normalize();
    const u = (firstEdge.lengthSq() >= lastEdge.lengthSq() ? firstEdge : lastEdge).normalize();
    const v = normal.clone().cross(u);
    const toPlane = (point: THREE.Vector3) => {
      const relative = point.clone().sub(origin);
      return new THREE.Vector2(relative.dot(u), relative.dot(v));
    };
    const points = face.map(toPlane);
    const bounds = new THREE.Box2().setFromPoints(points);
    const span = bounds.getSize(new THREE.Vector2());
    const shape = new THREE.Shape(points);
    if (faceIndex === 0 && slotBottom) shape.holes.push(new THREE.Path(slotBottom.map(toPlane)));
    if (faceIndex === 1 && slotTop) shape.holes.push(new THREE.Path(slotTop.map(toPlane)));

    for (const bore of remainingBores) {
      const mouth = new THREE.Vector3(...bore.mouth);
      const center = toPlane(mouth);
      if (
        normal[bore.axis] * bore.side < 1 - 1e-7 ||
        Math.abs(mouth.clone().sub(origin).dot(normal)) > 1e-7 ||
        !bounds.containsPoint(center)
      ) continue;

      const mouthRadius = bore.profile[0][1];
      const boreU = bore.axis === 'x' ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
      const boreV = normal.clone().cross(boreU);
      const circle = Array.from({ length: segments }, (_, i) => {
        const angle = -(i * Math.PI * 2) / segments;
        return toPlane(mouth.clone()
          .addScaledVector(boreU, Math.cos(angle) * mouthRadius)
          .addScaledVector(boreV, Math.sin(angle) * mouthRadius));
      });
      shape.holes.push(new THREE.Path(circle));

      // Matching bases keep the circular wall and both end-face openings on the same facets.
      if (bore.profile.length > 1) {
        const wallProfile = bore.profile.map(([depth, radius]) => new THREE.Vector2(radius, -depth));
        const wall = new THREE.LatheGeometry(wallProfile, segments);
        wall.applyMatrix4(new THREE.Matrix4().makeBasis(boreU, normal, boreV.clone().negate()).setPosition(mouth));
        geometry.push(wall);
      }
      remainingBores.delete(bore);
    }

    const surface = new THREE.ShapeGeometry(shape);
    const uv = surface.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, (uv.getX(i) - bounds.min.x) / span.x, (uv.getY(i) - bounds.min.y) / span.y);
    }
    surface.applyMatrix4(new THREE.Matrix4().makeBasis(u, v, normal).setPosition(origin));
    geometry.push(surface);
  }

  if (remainingBores.size > 0) throw new Error('Panel bore does not meet a matching face');
  const panel = mergeGeometries(geometry);
  geometry.forEach((surface) => surface.dispose());
  return panel;
}

export function buildPanelPart(
  id: string,
  geometry: THREE.BufferGeometry,
  material: THREE.MeshStandardMaterial,
  edgeMaterial: THREE.LineBasicMaterial,
  isWood = true,
) {
  const group = new THREE.Group();
  const mesh = new THREE.Mesh(geometry, material.clone());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  const edge = new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 32), edgeMaterial.clone());
  group.add(mesh, edge);
  return finalizeBuiltPart(id, { group, meshes: [mesh], edges: [edge] }, isWood);
}

/** Fit the eccentric head and its connecting pin into the model's existing 4.3 mm counterbore. */
export function buildCamFastener(palette: StudioMaterialPalette, shaft: number, radius = 0.006) {
  const cam = createCamLockGroup(palette.metal, palette.socket, palette.edge, radius);
  cam.group.rotation.x = Math.PI;
  cam.group.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(cam.group, true);
  const center = bounds.getCenter(new THREE.Vector3());
  const point = new THREE.Vector3();
  let radialExtent = 0;
  for (const mesh of cam.meshes) {
    const positions = mesh.geometry.getAttribute('position');
    for (let i = 0; i < positions.count; i++) {
      point.fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld).sub(center);
      radialExtent = Math.max(radialExtent, Math.hypot(point.x, point.z));
    }
  }
  const radialScale = radius / radialExtent;
  const axialScale = 0.0041 / (bounds.max.y - bounds.min.y);
  const head = new THREE.Group();
  head.scale.set(radialScale, axialScale, radialScale);
  head.position.set(-center.x * radialScale, -center.y * axialScale, -center.z * radialScale);
  head.add(cam.group);

  const connector = createHexScrewGroup(shaft, palette.metal, palette.socket, palette.edge, radius);
  const meshes = connector.meshes.slice(2);
  for (const mesh of connector.meshes.slice(0, 2)) {
    mesh.geometry.dispose();
    (mesh.material as THREE.Material).dispose();
    connector.group.remove(mesh);
  }
  for (const edge of connector.edges) {
    edge.geometry.dispose();
    (edge.material as THREE.Material).dispose();
    connector.group.remove(edge);
  }
  connector.group.add(head);
  return { group: connector.group, meshes: [...cam.meshes, ...meshes], edges: cam.edges };
}


const topId = 'lack-top';
const topWidth = 0.55;
const topThickness = 0.05;
const legHeight = 0.4;
const legWidth = 0.05;
const cornerCenter = 0.243;
const corners = [
  { key: 'fl', zh: '左前', en: 'Front left', x: -cornerCenter, z: cornerCenter },
  { key: 'fr', zh: '右前', en: 'Front right', x: cornerCenter, z: cornerCenter },
  { key: 'bl', zh: '左后', en: 'Back left', x: -cornerCenter, z: -cornerCenter },
  { key: 'br', zh: '右后', en: 'Back right', x: cornerCenter, z: -cornerCenter },
];
const boltId = (key: string) => `lack-bolt-${key}`;
const legId = (key: string) => `lack-leg-${key}`;
const boltIds = corners.map(({ key }) => boltId(key));

const parts: PartSpec[] = [
  {
    id: topId,
    name: '方形桌板',
    enName: 'Square tabletop',
    category: 'panel',
    dimensions: '550 × 550 × 50 mm',
    material: '哑光白饰面',
    tip: '在软垫上认清四个角的预钻孔，桌腿由这一面接入。',
    disassembleTip: '厚桌板平放并包好四角，桌面与五金分开装箱。',
    stepIndex: 0,
    assembledPos: [0, legHeight + topThickness / 2, 0],
    assembledRot: [0, 0, 0],
    explodeOffset: [0, 0.19, 0],
    approachOffset: [0, 0.14, 0],
    iconKind: 'panel',
  },
  ...corners.map(({ key, zh, en, x, z }): PartSpec => ({
    id: boltId(key),
    name: `${zh}双头螺杆`,
    enName: `${en} hanger bolt`,
    ikeaCode: '#104321',
    category: 'hardware',
    dimensions: 'Ø 9.7 × 54 mm（含螺纹）',
    material: '镀锌钢',
    tip: '从桌板底侧沿孔轴入牙，四颗螺杆都留出相同的外露长度。',
    disassembleTip: '牢固的螺杆可留在桌板上并套保护帽，松动的螺杆单独装袋。',
    stepIndex: 1,
    assembledPos: [x, legHeight, z],
    assembledRot: [0, 0, 0],
    explodeOffset: [Math.sign(x) * 0.09, -0.13, Math.sign(z) * 0.09],
    approachOffset: [0, -0.073, 0],
    screwAxis: 'y',
    trayGroup: 'lack-bolts',
    iconKind: 'double-bolt',
  })),
  ...corners.map(({ key, zh, en, x, z }, index): PartSpec => ({
    id: legId(key),
    name: `${zh}方桌腿`,
    enName: `${en} square leg`,
    category: 'leg',
    dimensions: '50 × 50 × 400 mm',
    material: '哑光白饰面',
    tip: '让带孔端朝向桌板，沿螺纹旋入，最后把腿的外侧与桌边对齐。',
    disassembleTip: '托住桌腿，沿自身轴线慢慢旋下，在腿内侧标记原来的位置。',
    stepIndex: index < 2 ? index + 2 : 4,
    assembledPos: [x, legHeight / 2, z],
    assembledRot: [0, 0, 0],
    explodeOffset: [Math.sign(x) * 0.2, 0, Math.sign(z) * 0.19],
    approachOffset: [0, -0.095, 0],
    buildRotationSteps: index % 2 === 0 ? 2 : 1,
    buildRotateAxis: index % 2 === 0 ? 'x' : 'z',
    trayGroup: 'lack-legs',
    iconKind: 'leg',
  })),
];

const steps: StepSpec[] = [
  {
    index: 0,
    title: '认准桌板底面',
    disassembleTitle: '包好桌板',
    description: '桌面朝下放在干净的毛毯上，确认底部四角的沉孔完好。',
    disassembleDescription: '用护角包住桌板四角，桌面贴软垫平放运输。',
    tip: '空心桌板最容易在边角磕伤，先扫掉垫布上的硬屑。',
    partIds: [topId],
    hardwareSummary: '桌板 × 1',
    cameraPos: [0.92, 0.28, 1.03],
    cameraTarget: [0, 0.40, 0],
  },
  {
    index: 1,
    title: '旋入四颗双头螺杆',
    disassembleTitle: '保护外露的螺纹',
    description: '四个预钻孔各装一颗双头螺杆。扶正入牙，让四颗螺杆的外露长度一致。',
    disassembleDescription: '检查四颗螺杆。牢靠的可原位套帽保护，松动的取下后装入五金袋。',
    tip: '如果刚起牙就卡住，退回半圈重新找正，避免把孔拧偏。',
    partIds: boltIds,
    hardwareSummary: '#104321 × 4',
    cameraPos: [0.74, 0.22, 0.93],
    cameraTarget: [0, 0.34, 0],
  },
  {
    index: 2,
    title: '装左前桌腿',
    disassembleTitle: '旋下左前桌腿',
    description: '将左前腿带孔的一端对准螺杆，旋至腿顶贴合桌板。',
    disassembleDescription: '扶稳最后一条桌腿，沿腿轴旋出并贴上左前标签。',
    tip: '贴紧后把四方腿的平面转正，侧向用力会损伤预埋孔。',
    partIds: [legId('fl')],
    hardwareSummary: '左前桌腿 × 1',
    cameraPos: [-0.81, 0.53, 1.14],
    cameraTarget: [-0.055, 0.23, 0.08],
  },
  {
    index: 3,
    title: '装右前桌腿',
    disassembleTitle: '旋下右前桌腿',
    description: '让右前腿带孔端朝向桌板，拧至腿顶贴合，再对齐两条前腿的外侧。',
    disassembleDescription: '轻托桌腿再慢慢旋下，标记右前位置。',
    tip: '歪斜时先回退重找螺纹，护住方腿棱角。',
    partIds: [legId('fr')],
    hardwareSummary: '右前桌腿 × 1',
    cameraPos: [0.88, 0.58, 1.17],
    cameraTarget: [0.035, 0.23, 0.08],
  },
  {
    index: 4,
    title: '装后腿并检查落地',
    disassembleTitle: '倒放桌子并取下两条后腿',
    description: '旋入两条后腿，扶住桌板翻正，在平地上逐角轻按确认四脚都着地。',
    disassembleDescription: '清空桌面后把桌子倒放在软垫上，依次旋下两条后腿。',
    tip: '翻转时双手托桌板。若桌角有晃动，先检查腿顶是否拧到位。',
    partIds: [legId('bl'), legId('br')],
    hardwareSummary: '后桌腿 × 2',
    cameraPos: [0.91, 0.62, -1.16],
    cameraTarget: [0, 0.22, 0],
  },
];

const buildTasks: BuildTask[] = [
  { id: 'lack-place-top', interaction: 'snap', label: '放置桌板', sublabel: '辨认四孔所在的底面', partIds: [topId], primaryPartId: topId, needsAlignment: false },
  { id: 'lack-tighten-bolts', interaction: 'screw', label: '旋入双头螺杆', sublabel: '长按将四颗螺杆拧到位', partIds: boltIds, primaryPartId: boltIds[0], needsAlignment: false, hardwareHint: '#104321 × 4' },
  ...corners.map(({ key, zh }): BuildTask => ({
    id: `lack-fit-${key}`, interaction: 'snap',
    label: `装${zh}桌腿`,
    sublabel: '旋转到带孔端朝向桌板',
    partIds: [legId(key)],
    primaryPartId: legId(key),
    needsAlignment: true,
  })),
];

function buildParts() {
  const palette = createStudioMaterialPalette();
  const bevel = 0.0018;
  const rounded = (width: number, radius: number): Outline =>
    createRoundedRectShape(width, width, radius)
      .getPoints(6)
      .slice(0, -1)
      .map(({ x, y }) => [x, y]);
  const boreProfile: BoreProfile = [
    [0, 0.0061],
    [0.0036, 0.0061],
    [0.0036, 0.0051],
    [0.0275, 0.0051],
    [0.0275, 0],
  ];
  const topBores = corners.map(({ x, z }): PanelBore => ({
    mouth: [x, -topThickness / 2, z], axis: 'y', side: -1, profile: boreProfile,
  }));
  const top = createPanelGeometry(rounded(topWidth, 0.007), topThickness, topBores, {
    bevel,
    faceOutline: rounded(topWidth - 2 * bevel, 0.007 - bevel),
  });
  const result = new Map([[topId, buildPanelPart(topId, top, palette.matteWhite, palette.edge)]]);
  const legGeometry = createPanelGeometry(rectangularOutline(legWidth, legWidth), legHeight, [{
    mouth: [0, legHeight / 2, 0], axis: 'y', side: 1, profile: boreProfile,
  }]);
  for (const { key } of corners) {
    const leg = legId(key);
    const bolt = boltId(key);
    result.set(leg, buildPanelPart(leg, legGeometry.clone(), palette.matteWhite, palette.edge));
    result.set(bolt, finalizeBuiltPart(bolt, createDoubleEndedBoltGroup(0.052, palette.metal, palette.edge), false));
  }
  legGeometry.dispose();
  return result;
}

export const lackModel: FurnitureModelDefinition = {
  meta: {
    id: 'lack',
    series: 'LACK',
    cnName: '拉克 边桌',
    subtitle: '哑光白 · 旋入式方腿',
    articleNumber: '200.114.08',
    category: 'table',
    categoryLabel: '边桌',
    dimensions: '55 × 55 × 45 cm',
    materialSummary: '哑光白饰面 · 4 颗双头螺杆',
    difficulty: '轻松',
    estimatedMinutes: 10,
    partCount: 5,
    hardwareCount: 4,
    tagline: '方形厚桌板配四条旋入式方腿，一人也能拆装搬运。',
    swatchHex: '#F3F1EB',
    floorRingRadius: 0.48,
    defaultCameraPos: [1.02, 0.82, 1.28],
    defaultCameraTarget: [0, 0.215, 0],
    heroCameraPos: [0.91, 0.70, 1.15],
    heroCameraTarget: [0, 0.235, 0],
  },
  parts,
  steps,
  buildTasks,
  buildParts,
};
