import * as THREE from 'three';
import { BUILD_TASKS, PARTS, STEPS, RAIL_COORDS, STOOL_METRICS, frontLegZ, rearLegZ } from '../data/bekvamSpec';
import { buildBekvamParts } from '../three/bekvamGeometry';
import {
  createDowelGroup, createHexScrewGroup, createRoundedRectShape, createStudioMaterialPalette, finalizeBuiltPart,
} from '../three/materials';
import type { BuiltPartObject, FurnitureModelDefinition, Vec3 } from '../types/furniture';
import { buildPanelPart, createPanelGeometry, rectangularOutline, type PanelBore } from './lack';

const shaftRadius = 0.004;
const lockHeadRadius = 0.0068;
const depthScale = STOOL_METRICS.depth / (frontLegZ(0) - rearLegZ(0) + 0.036);
const baseStepHeight = 0.036;
const topRailHeight = 0.040;
const joints = [
  { key: 'lower-rear-rail', ...RAIL_COORDS.lowerRear, h: 0.042, d: 0.020 },
  { key: 'mid-front-rail', ...RAIL_COORDS.midFront, h: baseStepHeight, d: 0.022 },
  { key: 'top-rear-rail', ...RAIL_COORDS.topRear, h: topRailHeight, d: 0.022 },
  { key: 'top-front-rail', ...RAIL_COORDS.topFront, h: topRailHeight, d: 0.022 },
];

function blind(mouth: Vec3, axis: 'x' | 'y', side: -1 | 1, radius: number, depth: number): PanelBore {
  return { mouth, axis, side, profile: [[0, radius], [depth, radius], [depth, 0]] };
}
function screwBores(mouth: Vec3, axis: 'x' | 'y', side: -1 | 1, thickness: number): PanelBore[] {
  return [
    { mouth, axis, side, profile: [[0, lockHeadRadius], [0.0043, lockHeadRadius], [0.0043, shaftRadius], [thickness, shaftRadius]] },
    { mouth: [...mouth] as Vec3, axis, side: side === 1 ? -1 : 1, profile: [[0, shaftRadius]] },
  ].map((b, i) => {
    b.mouth[axis === 'x' ? 0 : 1] = (i ? -side : side) * thickness / 2;
    return b as PanelBore;
  });
}
function outline(w: number, d: number, r: number): [number, number][] {
  return createRoundedRectShape(w, d, r).getPoints(8).slice(0, -1).map(({ x, y }) => [x, y]);
}

function buildPrecisionParts(): Map<string, BuiltPartObject> {
  const result = buildBekvamParts();
  const palette = createStudioMaterialPalette();
  const { frameThickness: t, innerSpan: span, legTopY: yTop, lowerStepThickness: lowT, topStepThickness: topT, width } = STOOL_METRICS;
  const sideRotation = new THREE.Euler(0, 0, Math.PI / 2);
  function update(id: string, replacement: BuiltPartObject, keepLabel = false) {
    const old = result.get(id)!;
    for (const mesh of old.meshes) {
      if (keepLabel && mesh.geometry.type === 'PlaneGeometry') {
        replacement.group.add(mesh);
        replacement.meshes.push(mesh);
      } else {
        mesh.geometry.dispose();
        (mesh.material as THREE.Material).dispose();
      }
    }
    for (const line of old.edges) {
      line.geometry.dispose();
      (line.material as THREE.Material).dispose();
    }
    result.set(id, finalizeBuiltPart(id, replacement, replacement.isWood, replacement.isDowel));
  }
  for (const sign of [-1, 1] as const) {
    const id = sign === -1 ? 'side-frame-left' : 'side-frame-right';
    const inner = sign === 1 ? -1 : 1;
    const legWidth = 0.036;
    const makeLeg = (z: (y: number) => number, bores: PanelBore[]) =>
      createPanelGeometry([[0, z(0) - legWidth / 2], [yTop, z(yTop) - legWidth / 2],
        [yTop, z(yTop) + legWidth / 2], [0, z(0) + legWidth / 2]], t, bores, { rotation: sideRotation });
    const outerBores = (indexes: number[]) => indexes.flatMap((i) => {
      const { y, z } = joints[i];
      return screwBores([0, y, z], 'x', sign, t);
    });
    const dowel = RAIL_COORDS.dowel;
    const geometries = [
      makeLeg(rearLegZ, outerBores([0, 2])),
      makeLeg(frontLegZ, [...outerBores([1, 3]), blind([inner * t / 2, dowel.y, dowel.z], 'x', inner, 0.0045, 0.0165)]),
      ...[[yTop - 0.034, yTop], [0.218, 0.252], [0.128, 0.156]].map(([lo, hi]) =>
        createPanelGeometry([[lo, rearLegZ(lo) + legWidth / 2], [hi, rearLegZ(hi) + legWidth / 2],
          [hi, frontLegZ(hi) - legWidth / 2], [lo, frontLegZ(lo) - legWidth / 2]], t, [], { rotation: sideRotation })),
    ];
    const built = buildPanelPart(id, geometries[0], palette.birch, palette.edge);
    for (const geo of geometries.slice(1)) {
      const member = buildPanelPart(id, geo, palette.birch, palette.edge);
      built.group.add(...member.meshes, ...member.edges);
      built.meshes.push(...member.meshes);
      built.edges.push(...member.edges);
    }
    update(id, built);
  }

  for (const { key, h, d } of joints) {
    const holes = [
      blind([-span / 2, 0, 0], 'x', -1, shaftRadius, 0.027),
      blind([span / 2, 0, 0], 'x', 1, shaftRadius, 0.027),
      ...(key === 'lower-rear-rail' ? [] : screwBores([0, 0, 0], 'y', -1, h)),
    ];
    update(key, buildPanelPart(key, createPanelGeometry(rectangularOutline(span, d), h, holes), palette.birch, palette.edge),
      key === 'lower-rear-rail');
  }

  const lowerBores = [-1, 1].map((end) => blind(
    [end * span / 2, 0, RAIL_COORDS.dowel.z - 0.132], 'x', end === 1 ? 1 : -1, 0.0045, 0.0165,
  ));
  lowerBores.push(blind([0, -lowT / 2, RAIL_COORDS.midFront.z - 0.132], 'y', -1, shaftRadius, 0.020));
  const lower = createPanelGeometry(outline(span, 0.148, 0.008), lowT, lowerBores);
  update('lower-step', buildPanelPart('lower-step', lower, palette.birchLight, palette.edge));

  const bevel = 0.0015;
  const top = createPanelGeometry(outline(width, 0.22, 0.010), topT,
    [RAIL_COORDS.topRear, RAIL_COORDS.topFront].map(({ z }) => blind([0, -topT / 2, z + 0.045], 'y', -1, shaftRadius, 0.019)), {
      bevel, faceOutline: outline(width - 2 * bevel, 0.22 - 2 * bevel, 0.010 - bevel),
      throughSlot: outline(0.108, 0.028, 0.014),
    });
  update('top-step', buildPanelPart('top-step', top, palette.birchLight, palette.edge));

  for (const spec of PARTS.filter((p) => p.category === 'hardware')) {
    const { id } = spec;
    if (!spec.screwAxis) {
      update(id, finalizeBuiltPart(id, createDowelGroup(palette.dowel, palette.edge), false, true));
      continue;
    }
    const length = id.startsWith('screw-') ? 0.046 : id === 'bolt-lower-step' ? 0.049 : 0.052;
    const screw = createHexScrewGroup(length, palette.metal, palette.socket, palette.edge);
    screw.meshes.slice(-4).forEach((ring, i) => { ring.position.y = length * (0.42 + i * 0.15); });
    update(id, finalizeBuiltPart(id, screw, false));
  }
  for (const part of result.values()) part.group.scale.z = depthScale;
  return result;
}

export const bekvamModel: FurnitureModelDefinition = {
  meta: {
    id: 'bekvam',
    series: 'BEKVÄM',
    cnName: '贝卡姆 踏脚凳',
    subtitle: '实心桦木 · 两级梯形结构',
    articleNumber: '601.788.87',
    category: 'stool',
    categoryLabel: '凳子与梯凳',
    dimensions: '43 × 39 × 50 cm',
    materialSummary: '实心桦木 · 8颗长螺丝 · 2根木销 · 3颗锁紧螺栓',
    difficulty: '适中',
    estimatedMinutes: 15,
    partCount: 8,
    hardwareCount: 13,
    tagline: '经典 A 字实木踏脚凳，配标志性顶部手提镂空孔与隐蔽承重螺栓。',
    swatchHex: '#E8D5B7',
    ikeaUrl: 'https://www.ikea.cn/cn/zh/p/bekvaem-step-stool-birch-60178887/',
    floorRingRadius: 0.36,
    defaultCameraPos: [0.96, 0.84, 1.18],
    defaultCameraTarget: [0, 0.21, 0],
    heroCameraPos: [0.84, 0.68, 1.04],
    heroCameraTarget: [0, 0.24, 0],
  },
  parts: PARTS.map((part) => ({
    ...part,
    assembledPos: [part.assembledPos[0], part.assembledPos[1], part.assembledPos[2] * depthScale],
  })),
  steps: STEPS,
  buildTasks: BUILD_TASKS,
  buildParts: buildPrecisionParts,
};
