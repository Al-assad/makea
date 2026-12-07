import * as THREE from 'three';
import { BUILD_TASKS, PARTS, STEPS, RAIL_COORDS, STOOL_METRICS, frontLegZ, rearLegZ } from '../data/bekvamSpec';
import {
  createDowelGroup, createHexScrewGroup, createRoundedRectShape, createStudioMaterialPalette, finalizeBuiltPart,
} from '../three/materials';
import type { BuiltPartObject, FurnitureModelDefinition, PartPose, PartSpec, PrepGuide, StepSpec, StageCallout, UnpackChecklistItem, Vec3 } from '../types/furniture';
import { buildPanelPart, createPanelGeometry, rectangularOutline, type PanelBore } from './panelGeometry';

const shaftRadius = 0.004;
const lockHeadRadius = 0.0068;
const quarter = Math.PI / 2;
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
    { mouth, axis, side, profile: [[0, lockHeadRadius], [0.005, shaftRadius], [thickness, shaftRadius]] },
    { mouth: [...mouth] as Vec3, axis, side: side === 1 ? -1 : 1, profile: [[0, shaftRadius]] },
  ].map((b, i) => {
    b.mouth[axis === 'x' ? 0 : 1] = (i ? -side : side) * thickness / 2;
    return b as PanelBore;
  });
}
function outline(w: number, d: number, r: number): [number, number][] {
  return createRoundedRectShape(w, d, r).getPoints(8).slice(0, -1).map(({ x, y }) => [x, y]);
}

function screwGeometry(length: number, woodThread: boolean, palette: ReturnType<typeof createStudioMaterialPalette>) {
  const screw = createHexScrewGroup(length, palette.metal, palette.socket, palette.edge, lockHeadRadius - 0.00045);
  const [head, socket, stem, ...rings] = screw.meshes;
  const headR = lockHeadRadius - 0.00045;
  const recessR = 0.003;
  const drive = Array.from({ length: 6 }, (_, i) =>
    new THREE.Vector2(Math.cos(i * Math.PI / 3) * recessR, Math.sin(i * Math.PI / 3) * recessR),
  );
  const face = new THREE.Shape(new THREE.Path().absarc(0, 0, headR, 0, 2 * Math.PI).getPoints(16));
  face.holes.push(new THREE.Path(drive));
  const lip = new THREE.ShapeGeometry(face).rotateX(quarter);
  head.geometry.dispose();
  head.geometry = new THREE.LatheGeometry([
    new THREE.Vector2(headR, 0), new THREE.Vector2(headR, 0.0005),
    new THREE.Vector2(0.0029, 0.005), new THREE.Vector2(0.0028, 0.005),
  ], 32);
  screw.edges[0].geometry.dispose();
  screw.edges[0].geometry = new THREE.EdgesGeometry(lip, 30);
  const flange = new THREE.Mesh(lip, head.material);
  screw.group.add(flange);
  screw.meshes.push(flange);

  socket.position.y = 0.0016;
  socket.geometry.dispose();
  socket.geometry = new THREE.CylinderGeometry(recessR, recessR, 0.001, 6).rotateY(quarter);
  stem.position.y = 0;
  stem.geometry.dispose();
  stem.geometry = new THREE.LatheGeometry([
    new THREE.Vector2(0.0028, 0.004), new THREE.Vector2(0.0028, length - 0.006),
    new THREE.Vector2(woodThread ? 0.0004 : 0.0025, length), new THREE.Vector2(0, length),
  ], 18);

  for (const ring of rings) {
    ring.removeFromParent();
    ring.geometry.dispose();
    (ring.material as THREE.Material).dispose();
  }
  screw.meshes.splice(3, rings.length);
  const threadStart = woodThread ? 0.023 : length - 0.013;
  const pitch = woodThread ? 0.0032 : 0.0014;
  const turns = (length - 0.002 - threadStart) / pitch;
  const segments = Math.ceil(turns * 12);
  const helix = Array.from({ length: segments + 1 }, (_, i) => {
    const a = i / segments;
    const angle = a * turns * 2 * Math.PI;
    const radius = 0.00295 * (woodThread ? 1 - 0.57 * Math.max(0, (a - 0.84) / 0.16) : 1);
    return new THREE.Vector3(Math.cos(angle) * radius, threadStart + a * turns * pitch, Math.sin(angle) * radius);
  });
  const thread = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(helix), helix.length * 2, woodThread ? 0.00065 : 0.00040, 6),
    palette.metal.clone(),
  );
  screw.meshes.push(thread);
  screw.group.add(thread);
  return screw;
}

function buildPrecisionParts(): Map<string, BuiltPartObject> {
  const result = new Map<string, BuiltPartObject>();
  const palette = createStudioMaterialPalette();
  const beech = palette.birch;
  const beechFace = palette.birchLight;
  beech.color.setHex(0xe5bd97);
  beechFace.color.setHex(0xeac8a6);
  const { frameThickness: t, innerSpan: span, legTopY: yTop, lowerStepThickness: lowT, topStepThickness: topT, width } = STOOL_METRICS;
  const sideRotation = new THREE.Euler(0, 0, quarter);
  function add(id: string, built: BuiltPartObject) {
    built.group.scale.z = depthScale;
    result.set(id, built);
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
      ...[[yTop - 0.034, yTop], [0.218, 0.252]].map(([lo, hi]) =>
        createPanelGeometry([[lo, rearLegZ(lo) + legWidth / 2], [hi, rearLegZ(hi) + legWidth / 2],
          [hi, frontLegZ(hi) - legWidth / 2], [lo, frontLegZ(lo) - legWidth / 2]], t, [], { rotation: sideRotation })),
    ];
    const built = buildPanelPart(id, geometries[0], beech, palette.edge);
    for (const geo of geometries.slice(1)) {
      const member = buildPanelPart(id, geo, beech, palette.edge);
      built.group.add(...member.meshes, ...member.edges);
      built.meshes.push(...member.meshes);
      built.edges.push(...member.edges);
    }
    add(id, finalizeBuiltPart(id, built, true));
  }

  for (const { key, h, d } of joints) {
    const holes = [
      blind([-span / 2, 0, 0], 'x', -1, shaftRadius, 0.028),
      blind([span / 2, 0, 0], 'x', 1, shaftRadius, 0.028),
      ...(key === 'lower-rear-rail' ? [] : screwBores([0, 0, 0], 'y', -1, h)),
    ];
    const rail = buildPanelPart(key, createPanelGeometry(rectangularOutline(span, d), h, holes), beech, palette.edge);
    if (key === 'lower-rear-rail') {
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 72;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#f7f2e5';
      ctx.fillRect(0, 0, 256, 72);
      ctx.fillStyle = '#49443d';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText('BEKVÄM', 12, 26);
      ctx.font = '14px sans-serif';
      ctx.fillText('Check screws periodically', 12, 51);
      const map = new THREE.CanvasTexture(canvas);
      map.colorSpace = THREE.SRGBColorSpace;
      const label = new THREE.Mesh(new THREE.PlaneGeometry(0.074, 0.021),
        new THREE.MeshStandardMaterial({ map, roughness: 0.92 }));
      label.position.set(-0.048, 0, d / 2 + 0.0002);
      rail.group.add(label);
      rail.meshes.push(label);
      add(key, finalizeBuiltPart(key, rail, true));
    } else {
      add(key, rail);
    }
  }

  const lowerBores = [-1, 1].map((end) => blind(
    [end * span / 2, 0, RAIL_COORDS.dowel.z - 0.132], 'x', end === 1 ? 1 : -1, 0.0045, 0.0165,
  ));
  lowerBores.push(blind([0, -lowT / 2, RAIL_COORDS.midFront.z - 0.132], 'y', -1, shaftRadius, 0.020));
  const lower = createPanelGeometry(outline(span, 0.148, 0.008), lowT, lowerBores, {
    bevel: 0.0014, faceOutline: outline(span - 0.0028, 0.1452, 0.0066),
  });
  add('lower-step', buildPanelPart('lower-step', lower, beechFace, palette.edge));

  const bevel = 0.0015;
  const top = createPanelGeometry(outline(width, 0.22, 0.010), topT,
    [RAIL_COORDS.topRear, RAIL_COORDS.topFront].map(({ z }) => blind([0, -topT / 2, z + 0.045], 'y', -1, shaftRadius, 0.019)), {
      bevel, faceOutline: outline(width - 2 * bevel, 0.22 - 2 * bevel, 0.010 - bevel),
      throughSlot: Array.from({ length: 64 }, (_, i) => {
        const a = i * 2 * Math.PI / 64;
        return [0.054 * Math.cos(a), 0.014 * Math.sin(a)];
      }),
    });
  add('top-step', buildPanelPart('top-step', top, beechFace, palette.edge));

  for (const spec of PARTS.filter((p) => p.category === 'hardware')) {
    const { id } = spec;
    if (!spec.screwAxis) {
      add(id, finalizeBuiltPart(id, createDowelGroup(palette.dowel, palette.edge, 0.030), false, true));
      continue;
    }
    const woodThread = id.startsWith('screw-');
    const length = woodThread ? 0.050 : id === 'bolt-lower-step' ? 0.049 : 0.052;
    add(id, finalizeBuiltPart(id, screwGeometry(length, woodThread, palette), false));
  }
  return result;
}

const layouts: Record<string, { code: string; icon: string; pos: Vec3; rot?: Vec3; explode: Vec3 }> = {
  'side-frame-left': { code: 'A', icon: 'frame-left', pos: [-0.82, 0.012, -0.25], rot: [0, -quarter, -quarter], explode: [-0.16, 0, -0.012] },
  'side-frame-right': { code: 'B', icon: 'frame-right', pos: [-0.38, 0.012, 0.18], rot: [0, quarter, quarter], explode: [0.16, 0, 0.012] },
  'lower-rear-rail': { code: 'C', icon: 'rail-label', pos: [0.41, 0.021, -0.20], explode: [0, -0.036, -0.14] },
  'mid-front-rail': { code: 'D', icon: 'rail-hole', pos: [0.41, 0.018, -0.12], explode: [0, -0.030, 0.106] },
  'top-rear-rail': { code: 'E', icon: 'rail-hole', pos: [0.41, 0.020, -0.04], explode: [0, 0.068, -0.116] },
  'top-front-rail': { code: 'F', icon: 'rail-hole', pos: [0.41, 0.020, 0.04], explode: [0, 0.068, 0.090] },
  'lower-step': { code: 'G', icon: 'step-lower', pos: [0.41, 0.011, 0.25], explode: [0, 0.052, 0.195] },
  'top-step': { code: 'H', icon: 'step-top', pos: [0.41, 0.011, -0.39], explode: [0, 0.174, -0.032] },
};

const parts: PartSpec[] = PARTS.map((part) => {
  const [x, y, z] = part.assembledPos;
  const assembledPos: Vec3 = [x, y, z * depthScale];
  const common = { ...part, assembledPos, unpackRot: [0, 0, 0] as Vec3 };
  const layout = layouts[part.id];
  if (layout) {
    return {
      ...common, material: '实木', iconKind: layout.icon, partCode: layout.code,
      dimensions: part.id === 'top-step' ? '430 × 211 × 22 mm' : part.id === 'lower-step' ? '342 × 142 × 22 mm' : part.dimensions,
      unpackPos: layout.pos, unpackRot: layout.rot ?? common.unpackRot, explodeOffset: layout.explode,
      ...(part.id === 'lower-rear-rail' ? { name: '下后防倾横档', tip: '标签朝内，横档两端贴紧后腿，防止侧框扭摆。' } : {}),
      ...(part.id === 'lower-step' ? { approachOffset: [0.16, 0, 0], tip: '将底部盲孔朝下，左端木销与侧框内孔对齐。' } : {}),
    };
  }
  if (!part.screwAxis) {
    const side = x < 0 ? -1 : 1;
    return {
      ...common, partCode: 'I', iconKind: 'dowel', unpackPos: [-0.02 + side * 0.04, 0.0042, 0.33],
      unpackRot: [quarter, 0, 0], explodeOffset: [side * 0.10, 0.078, 0.14],
      material: '实木 · 纵向排气纹', dimensions: 'Ø8 × 30 mm',
    };
  }
  const woodThread = part.screwAxis === 'x';
  const side = x < 0 ? -1 : 1;
  const rank = woodThread ? Number(part.id.slice(-1)) - 1 : ['bolt-lower-step', 'bolt-top-rear', 'bolt-top-front'].indexOf(part.id);
  if (woodThread) assembledPos[0] = side * (STOOL_METRICS.frameX + STOOL_METRICS.frameThickness / 2 - 0.0006);
  else assembledPos[1] -= 0.0015;
  return {
    ...common, partCode: woodThread ? 'J' : 'K', iconKind: woodThread ? 'screw' : 'bolt',
    dimensions: woodThread ? 'Ø6 × 50 mm' : part.id === 'bolt-lower-step' ? 'M6 × 49 mm' : 'M6 × 52 mm',
    unpackPos: woodThread ? [-0.10 + rank * 0.065, 0.0065, x < 0 ? 0.45 : 0.54] : [0.27 + rank * 0.066, 0.0065, 0.43],
    unpackRot: [quarter, 0, 0],
    explodeOffset: woodThread ? [side * 0.227, layouts[joints[rank].key].explode[1] * 0.72, layouts[joints[rank].key].explode[2] * 0.72]
      : [rank === 0 ? 0 : rank === 1 ? -0.026 : 0.026, rank === 0 ? -0.058 : 0.012, rank === 1 ? -0.092 : 0.105],
  };
});

const partMap = new Map(parts.map((part) => [part.id, part]));
const byCode = new Map<string, PartSpec[]>();
for (const part of parts) {
  const code = part.partCode!;
  const family = byCode.get(code) ?? [];
  family.push(part);
  byCode.set(code, family);
}
const hardwareNames: Record<string, string> = { I: '木定位销', J: '沉头内六角木螺钉', K: '踏板锁紧螺栓' };
const checklist: UnpackChecklistItem[] = [...byCode].sort(([a], [b]) => a.localeCompare(b)).map(([code, family]) => {
  const first = family[0];
  return {
    id: code, code, name: hardwareNames[code] ?? first.name,
    spec: code === 'K' ? 'M6 · 49 / 52 mm' : first.dimensions, qty: family.length,
    iconKind: first.iconKind!, partIds: family.map(({ id }) => id), isHardware: first.category === 'hardware',
  };
});
const tools = [
  { id: 'allen', name: '4 mm 内六角扳手', iconKind: 'allen-key', required: true, workaround: '可用同规格短柄内六角扳手替换。' },
  { id: 'mallet', name: '橡胶锤', iconKind: 'hammer', required: false, workaround: '松配合的木销可徒手压入，紧一些的隔废木轻敲。' },
];
const prepGuide: PrepGuide = {
  tools, checklist, floorSpace: '约 1.5 × 1.5 米平整空地', people: '1 人；合框时可请另一人扶住横档',
  unpackCameraPos: [-0.13, 4.12, 1.28], unpackCameraTarget: [-0.16, 0, 0.075],
  unpackCallouts: checklist.map(({ id, name, partIds }) => {
    const part = partMap.get(partIds[0])!;
    const [x, y, z] = part.unpackPos!;
    const offset = part.category === 'frame' ? 0.24 : 0;
    return { id, text: id, sub: name, pos: [x, y + 0.015, z + offset], partIds };
  }),
};

const dowelIds = ['dowel-left', 'dowel-right'];
const prepShift: Vec3 = [0.19, -0.253, 0.44];
const fitShift = partMap.get('lower-step')!.approachOffset;
function dowelPrep(part: PartSpec): PartPose {
  return { pos: part.assembledPos.map((v, axis) => v + prepShift[axis]) as Vec3, rot: part.assembledRot };
}
const minutes = [15, 14, 11, 9, 7, 5, 3, 2];
const guidance = [
  ['确认左框的四个沉孔朝外，前斜腿朝踏步方向。', '扶住侧框摆正，确认四个沉孔都能从外面看见。', '四根横档全部移除后，将左框平放收好。', '用纸板隔开两块侧框，免得运输时木面互相磨擦。'],
  ['将防倾横档、下踏板托梁和两根顶横梁贴到对应的腿上，逐颗旋入四颗长木螺钉。', '横档端面贴齐后先留一点余量，合右框后再收紧。', '一手托横档，一手退螺钉，逐根分开左框与横档。', '上下横档拆下后分开放，避免混淆中心通孔。'],
  ['把下踏板暂放在框旁，从两端敲入木销，每端留出约 15 mm。', '用橡胶锤轻敲，直到两端露出的长度一致。', '退出松动的木销，紧销可留在踏板内。', '沿孔轴轻晃拔出，避免左右掰折。'],
  ['托住下踏板，让左端木销进入侧框内孔，板底坐到前托梁上。', '底部盲孔与横梁的竖向通孔要对正。', '右侧框移开后，向右平抽下踏板。', '横向取板时也要扶住踏板尾端，避免扭到木销。'],
  ['双手托住右框，先找准下踏板木销，再贴合四根横档的端面。', '一边对孔一边贴合，两侧前斜腿应朝同一方向。', '退完四颗右侧螺钉后，水平拉开右框。', '右框还未脱离木销时，双手扶住上下两端。'],
  ['在右框四个沉孔内逐颗起牙，再对称锁紧两侧的八颗长木螺钉。', '上下交替加力，直到螺钉头沉平、横档端面无缝。', '扶住横档，从右框交替退掉四颗木螺钉。', '最后一颗退松前托住右框和下踏板。'],
  ['从前托梁的底孔向上拧入单颗下踏板螺栓。', '螺栓头贴住沉孔底部时，踏板也应贴紧托梁。', '一手扶住踏板，另一手从前托梁下方退下这颗螺栓。', '留着两侧框扶住踏板，避免提前抽离。'],
  ['把带手提孔的顶踏板平放在前后横梁上，从横梁底部拧入两颗螺栓。', '整凳放到平地，轻压顶板确认四脚都着地，再检查各处螺钉。', '先松开前后两颗顶板螺栓，双手向上提走顶踏板。', '从顶板下面托稳板件，再退最后一颗螺栓。'],
];
const steps: StepSpec[] = STEPS.map((step, index) => {
  const [description, tip, disassembleDescription, disassembleTip] = guidance[index];
  const links = step.partIds.map((id) => partMap.get(id)!);
  const needs = checklist.flatMap(({ code, name, spec, iconKind }) => {
    const matching = links.filter((part) => part.partCode === code);
    return matching.length ? [{ code, name, spec, iconKind, qty: String(matching.length), highlightPartIds: matching.map(({ id }) => id) }] : [];
  });
  const tool = index === 2 ? tools[1] : step.usesAllenKey ? tools[0] : undefined;
  if (tool) needs.push({ code: '', spec: '', name: tool.name, iconKind: tool.iconKind, qty: '1', highlightPartIds: [] });
  const allVisible: Record<string, PartPose> = {};
  if (index === 2 || index === 3) {
    for (const part of parts.filter((p) => p.stepIndex <= index)) {
      allVisible[part.id] = { pos: part.assembledPos, rot: part.assembledRot };
    }
  }
  if (index === 2) {
    for (const id of ['lower-step', ...dowelIds]) allVisible[id] = dowelPrep(partMap.get(id)!);
  }
  if (index === 3) {
    for (const id of dowelIds) allVisible[id].approachOffset = fitShift;
  }
  const callouts: StageCallout[] = needs.filter(({ code }) => code).map(({ code, name, highlightPartIds }) => {
    const part = partMap.get(highlightPartIds[0])!;
    const [x, y, z] = allVisible[part.id]?.pos ?? part.assembledPos;
    return { id: code!, text: code!, sub: name, pos: [x, part.category === 'frame' ? 0.36 : y + 0.014, z], partIds: highlightPartIds };
  });
  return {
    ...step, description, tip, disassembleDescription, disassembleTip,
    ...(index === 2 ? { title: '敲入两根下踏板木销', cameraPos: [0.82, 0.71, 1.07] as Vec3, cameraTarget: [0, 0.15, 0.19] as Vec3,
      loupe: { kind: 'dowel-tap' as const, anchorPos: allVisible['dowel-right'].pos, caption: '沿孔轴敲入一半' },
    } : {}),
    ...(index === 2 || index === 3 ? { partOverrides: allVisible, isolateParts: true } : {}),
    ...(index === 3 ? { partIds: [...step.partIds, ...dowelIds] } : {}),
    needItems: needs, callouts, estimatedMinutesLeft: minutes[index],
  };
});

const buildTasks = BUILD_TASKS.flatMap((task) => {
  const step = partMap.get(task.primaryPartId)!.stepIndex;
  // Give each fastener its own tool motion and target hole.
  return task.interaction === 'screw' || task.interaction === 'tap-hammer'
    ? task.partIds.map((id) => ({
      ...task, id: `task-fit-${id}`, label: partMap.get(id)!.name, sublabel: partMap.get(id)!.dimensions,
      partIds: [id], primaryPartId: id, guideStepIndex: step,
    }))
    : [{ ...task, guideStepIndex: step }];
});

export const bekvamModel: FurnitureModelDefinition = {
  meta: {
    id: 'bekvam',
    series: 'BEKVÄM',
    cnName: '贝卡姆 踏脚凳',
    subtitle: '实心榉木 · 两级梯形结构',
    articleNumber: '601.788.87',
    category: 'stool',
    categoryLabel: '凳子与梯凳',
    dimensions: '43 × 39 × 50 cm',
    materialSummary: '实心榉木 · 8 颗沉头木螺钉 · 2 根木销 · 3 颗锁紧螺栓',
    difficulty: '适中',
    estimatedMinutes: 15,
    partCount: 8,
    hardwareCount: 13,
    tagline: '经典 A 字实木踏脚凳，配标志性顶部手提镂空孔与隐蔽承重螺栓。',
    swatchHex: '#E5BD97',
    ikeaUrl: 'https://www.ikea.cn/cn/zh/p/bekvaem-step-stool-beech-60178887/',
    floorRingRadius: 0.36,
    defaultCameraPos: [0.96, 0.84, 1.18],
    defaultCameraTarget: [0, 0.21, 0],
    heroCameraPos: [0.84, 0.68, 1.04],
    heroCameraTarget: [0, 0.24, 0],
  },
  parts, steps, buildTasks, prepGuide,
  buildParts: buildPrecisionParts,
};
