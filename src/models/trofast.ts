import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createRoundedRectShape } from '../three/materials';
import type { PartSpec, StageCallout, StepNeedItem, UnpackChecklistItem, Vec3 } from '../types/furniture';
import { FurnitureKit, pair, section } from './fjallbo';
import { rectangularOutline } from './lack';

const W = 0.940, D = 0.440, H = 0.910;
const T = 0.026;
const BAY = (W - T * 4) / 3;
const baseTop = T;
const grooveDepth = 0.007;
const grooveHeight = 0.009;
const rimEngagement = 0.0055;
const quarter = Math.PI / 2;
const kit = new FurnitureKit('trofast', '实心松木 · 浅色清漆');
const bayHeights = [H, 0.665, 0.420];
const uprightHeights = [H, ...bayHeights].map((height) => height - T);
const uprightXs = uprightHeights.map((_, i) => (i - 1.5) * (BAY + T));
const bayXs = uprightXs.slice(0, 3).map((x) => x + (BAY + T) / 2);
const tierNames = ['高', '中', '低'];
const tracks = bayHeights.map((height) => [height - 0.34, height - 0.235, height - 0.13]);
const bevel = 0.0011;

function boardProfile(w: number) {
  return { outline: rectangularOutline(w, D), bevel, faceOutline: rectangularOutline(w - 2 * bevel, D - 2 * bevel) };
}

const base = kit.board('base', '贯通底板', [W, T, D], [0, baseTop - T / 2, 0], 'pine', {
  partCode: 'A', explodeOffset: [0, -0.155, -0.025], approachOffset: [0, -0.09, 0],
}, 0, undefined, boardProfile(W));

// Cut continuous channels into the upright's extrusion profile. The recessed
// bearing faces run the full depth and support the bin rim on both sides.
function groovedProfile(index: number, centerY: number, height: number) {
  const outline: [number, number][] = [];
  for (const side of pair) {
    const face = side * T / 2;
    const trackHeights = tracks[index + (side === -1 ? -1 : 0)] ?? [];
    const lowerToUpper = side === 1;
    const direction = lowerToUpper ? 1 : -1;
    outline.push([face, direction * height / 2]);
    for (const y of lowerToUpper ? trackHeights : [...trackHeights].reverse()) {
      const bottom = y - centerY;
      const top = bottom + grooveHeight;
      const [first, last] = lowerToUpper ? [bottom, top] : [top, bottom];
      const recess = face - side * grooveDepth;
      outline.push([face, -first], [recess, -first], [recess, -last], [face, -last]);
    }
    outline.push([face, -direction * height / 2]);
  }
  return { outline: outline.reverse(), rotation: new THREE.Euler(quarter, 0, 0), extrusion: D };
}

const uprights = uprightXs.map((x, i) => {
  const height = uprightHeights[i] - baseTop;
  const y = baseTop + height / 2;
  const travel = [-0.255, -0.076, 0.076, 0.255][i];
  return kit.board(`upright-${i}`, ['高侧板', '高隔板', '中隔板', '低侧板'][i],
    [T, height, D], [x, y, 0], 'pine', {
      partCode: 'BCDE'[i], category: 'frame', iconKind: 'panel-tall',
      explodeOffset: [travel, 0.03 * (3 - i), i % 2 ? -0.085 : 0.085],
      approachOffset: [0, 0.14, 0], tip: '先对底边的木销孔，再让成对的滑槽面朝格内。',
      disassembleTip: '沿底部木销轴线竖直抬起，避免撬裂端孔。',
    }, 0, undefined, groovedProfile(i, y, height));
});

const caps = bayHeights.map((height, i) => {
  const w = BAY + T * (i ? 1 : 2);
  const x = bayXs[i] + (i ? T / 2 : 0);
  return kit.board(`top-${i}`, `${tierNames[i]}格顶板`, [w, T, D], [x, height - T / 2, 0], 'pine', {
    partCode: 'FGH'[i], iconKind: 'panel-wide', explodeOffset: [(i - 1) * 0.12, 0.20, -0.045 - i * 0.05],
    tip: '把带定位盲孔的板面朝下，前沿对齐立板。',
    disassembleTip: '松开压住顶板的螺钉后，沿定位销平抬。',
  }, 0, undefined, boardProfile(w));
});

const bottomPins = uprights.flatMap((upright, i) => pair.map((side, j) =>
  kit.dowel(`base-dowel-${i}-${j}`, base, upright, [upright.spec.assembledPos[0], 0, side * 0.116], true),
));
const topPins = uprights.flatMap((upright, i) => pair.map((side, j) =>
  kit.dowel(`top-dowel-${i}-${j}`, upright, caps[Math.max(0, i - 1)], [upright.spec.assembledPos[0], 0, side * 0.116], true),
));
const bottomScrews = uprights.map((upright, i) => kit.screw(`screw-0-${i}`, base, upright,
  [upright.spec.assembledPos[0], 0, 0], 'y', -1, '#105251'));
const topScrews = uprights.map((upright, i) => kit.screw(`screw-1-${i}`, caps[Math.max(0, i - 1)], upright,
  [upright.spec.assembledPos[0], 0, 0], 'y', 1, '#105251'));
const stepScrews = caps.slice(1).flatMap((cap, i) => pair.map((side, j) => {
  const z = side * 0.155;
  return kit.screw(`screw-2-${i}-${j}`, uprights[i + 1], cap, [0, cap.spec.assembledPos[1], z], 'x', -1, '#105251');
}));
const screws = [...bottomScrews, ...topScrews, ...stepScrews];
const pins = [...bottomPins, ...topPins];

function binGeometry(h: number): THREE.BufferGeometry {
  const w = BAY + 2 * rimEngagement;
  const d = 0.411;
  const wall = 0.0028;
  type Ring = { w: number; d: number; y: number; r: number };
  const rings: Ring[] = [
    { w: w - 0.089, d: d - 0.081, y: -h, r: 0.020 },
    { w: w - 0.077, d: d - 0.069, y: -h + 0.007, r: 0.023 },
    { w: w - 0.034, d: d - 0.025, y: -0.0045, r: 0.025 },
    { w: w - 0.033, d: d - 0.024, y: 0, r: 0.025 },
    { w: w - 0.004, d: d - 0.004, y: 0, r: 0.028 },
    { w, d, y: 0.0022, r: 0.029 },
    { w: w - 0.001, d: d - 0.001, y: 0.0053, r: 0.029 },
    { w: w - 0.005, d: d - 0.005, y: 0.007, r: 0.028 },
    { w: w - 0.021, d: d - 0.018, y: 0.007, r: 0.025 },
    { w: w - 0.031, d: d - 0.028, y: -0.004, r: 0.024 },
    { w: w - 0.077 - wall * 2, d: d - 0.069 - wall * 2, y: -h + 0.010, r: 0.020 },
    { w: w - 0.089 - wall * 2, d: d - 0.081 - wall * 2, y: -h + 0.0035, r: 0.017 },
  ];

  const contours = rings.map(({ w, d, r }) => createRoundedRectShape(w, d, r).getPoints(8).slice(0, -1));
  const n = contours[0].length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (const [row, outline] of contours.entries()) {
    outline.forEach(({ x, y: z }, i) => {
      positions.push(x, rings[row].y, z);
      uvs.push(i / (n - 1), row / (rings.length - 1));
      if (row === 0) return;
      const next = (i + 1) % n;
      const a = (row - 1) * n + i, b = row * n + i, c = row * n + next, d = (row - 1) * n + next;
      indices.push(a, b, c, a, c, d);
    });
  }
  const shell = new THREE.BufferGeometry();
  shell.setIndex(indices);
  shell.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  shell.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  shell.computeVertexNormals();

  const cap = (r: Ring, normal: 1 | -1) => new THREE.ShapeGeometry(createRoundedRectShape(r.w, r.d, r.r), 8)
    .rotateX(-normal * Math.PI / 2).translate(0, r.y, 0);
  const base = cap(rings[0], -1);
  const floor = cap(rings[rings.length - 1], 1);
  const result = mergeGeometries([shell, base, floor]);
  [shell, base, floor].forEach((g) => g.dispose());
  return result;
}

const binLayout = [
  { bay: 0, row: 1, depth: 0.247, name: '暖白深盒', surface: 'matteWhite' },
  { bay: 0, row: 2, depth: 0.076, name: '鼠尾草绿浅盒', surface: 'matteSage' },
  { bay: 1, row: 1, depth: 0.182, name: '陶土色中盒', surface: 'terracotta' },
  { bay: 1, row: 2, depth: 0.076, name: '暖白浅盒', surface: 'matteWhite' },
  { bay: 2, row: 2, depth: 0.182, name: '灰蓝中盒', surface: 'ikeaBlue' },
] as const;

const boxes = binLayout.map(({ bay, row, depth, name, surface }, i) => {
  const box = kit.shape(`bin-${i}`, `${tierNames[bay]}格${name}`, [BAY + 2 * rimEngagement, depth + 0.007, 0.411],
    [bayXs[bay], tracks[bay][row], 0.005], surface, () => [{ geometry: binGeometry(depth) }], {
      partCode: 'KLMNO'[i], iconKind: 'cube', material: '聚丙烯 · 一体翻边',
      explodeOffset: [0, 0.015 * (row - 1), 0.29 + 0.23 * (row - 1) + (2 - bay) * 0.027],
      approachOffset: [0, 0, 0.46],
      tip: '托住盒口，两条翻边同时滑入同一高度的木槽。',
      disassembleTip: '先清空，双手托住盒口，沿原来的木槽水平抽出。',
    });
  const make = box.make;
  box.make = (palette) => ({ ...make(palette), isWood: false });
  return box;
});

kit.stage('放平贯通底板', '在地上铺开箱纸板，将底板较窄的沉孔面朝上。', '抬起底板，用纸板包住四角。', '先确认底板四周有足够空间移动。', section(base, 'snap', 'x'));
kit.stage('敲入八枚底部木销', '把木销放入底板两侧和中间的成对盲孔，沿孔轴轻敲到约一半。', '取下立板后收起松脱的木销；紧销可以留在盲孔里。', '逐个敲入，检查每对木销的露出长度一致。',
  ...bottomPins.map((pin) => section(pin, 'tap-hammer')));
kit.stage('立起四块带槽立板', '从高端到低端，把两块侧板和两块隔板逐块落到木销上。', '托住每块立板，竖直抬离底部木销。', '三格同一排的左右滑槽要平齐。',
  ...uprights.map((upright) => section(upright, 'snap', 'y')));
kit.stage('装好三层阶梯顶板', '先敲入立板上沿的木销，再将高、中、低三块顶板依次对准木销和板边。', '退出连接螺钉后，托起三块顶板，再收松脱的木销。', '矮顶板左端抵住相邻高隔板，右端盖在立板上。',
  ...topPins.map((pin) => section(pin, 'tap-hammer')), ...caps.map((cap) => section(cap, 'snap', 'x')));
kit.stage('锁紧底板和阶梯接缝', '逐颗起牙，锁上底板、顶板和两道阶梯接缝。', '抽出储物盒并托稳框体，再松开顶端、接缝与底部螺钉。', '先把接缝合齐，再逐侧交替拧紧。',
  ...topScrews.map((screw) => section(screw, 'screw')), ...stepScrews.map((screw) => section(screw, 'screw')),
  ...bottomScrews.map((screw) => section(screw, 'screw')));
kit.stage('先试装两只中深储物盒', '从柜前把陶土色和灰蓝色储物盒沿中、低格的木槽推入。', '分别托住两个盒口，平拉退出中、低格。', '确认两边盒沿都落在同一排槽底，再继续推。',
  ...[boxes[2], boxes[4]].map((bin) => section(bin, 'slide-track')));
kit.stage('装入深盒和两只浅盒', '先把高格深盒推到位，再将两只浅盒推入高格和中格的上排木槽。', '先抽出上排浅盒，再托住高格深盒向前取出。', '水平推拉一次，每只盒沿都应在木槽内顺畅移动。',
  ...[boxes[0], boxes[1], boxes[3]].map((bin) => section(bin, 'slide-track')));

const model = kit.finish({
  id: 'trofast', series: 'TROFAST', cnName: '舒法特 储物组合', articleNumber: '896.072.03',
  category: 'storage', categoryLabel: '储物组合', dimensions: '94 × 44 × 91 cm',
  subtitle: '阶梯松木柜框 · 五只分色储物盒', materialSummary: '实心松木 · 实木定位销 · 镀锌钢螺钉 · 聚丙烯储物盒',
  difficulty: '适中', estimatedMinutes: 32, tagline: '三格由高到低，深浅储物盒直接沿松木滑槽推入。',
  swatchHex: '#E8C18A',
}, [W, H, D]);

function place(part: PartSpec, pos: Vec3, rot: Vec3 = [0, 0, 0]) {
  part.unpackPos = pos;
  part.unpackRot = rot;
}

place(base.spec, [0.785, T / 2, -0.52], [0, quarter, 0]);
uprights.forEach(({ spec }, i) => {
  const faceUp = i === uprights.length - 1 ? -quarter : quarter;
  place(spec, [-1.17 + 0.49 * i, T / 2, -0.52], [0, faceUp, faceUp]);
});
caps.forEach(({ spec }, i) => place(spec, [1.24, T / 2, -0.70 + i * 0.50]));
boxes.forEach(({ spec }, i) => {
  place(spec, [-1.12 + (i % 3) * 0.38, binLayout[i].depth, i < 3 ? 0.23 : 0.72]);
});
pins.forEach(({ spec }, i) => {
  spec.partCode = 'I';
  spec.specDetail = 'Ø8 × 28 mm';
  spec.explodeOffset = [i % 2 ? 0.024 : -0.024, i < bottomPins.length ? 0.10 : 0.13, i % 2 ? 0.035 : -0.035];
  place(spec, [0.57 + (i % 4) * 0.058, 0.0042, 0.09 + Math.floor(i / 4) * 0.065], [quarter, 0, 0]);
});
screws.forEach(({ spec }, i) => {
  spec.partCode = 'J';
  spec.specDetail = 'Ø6 × 39 mm';
  spec.name = '长内六角木螺钉';
  spec.explodeOffset = spec.approachOffset.map((value, axis) => value * 2.1 + (axis === 2 ? 0.055 : 0)) as Vec3;
  place(spec, [0.95 + (i % 4) * 0.058, 0.0055, 0.64 + Math.floor(i / 4) * 0.076], [quarter, 0, 0]);
});

const byCode = new Map<string, PartSpec[]>();
for (const part of model.parts) {
  const code = part.partCode!;
  const group = byCode.get(code) ?? [];
  group.push(part);
  byCode.set(code, group);
}

const checklist: UnpackChecklistItem[] = [...byCode].sort(([a], [b]) => a.localeCompare(b)).map(([code, members]) => {
  const first = members[0];
  return {
    id: code, code, name: first.name, spec: first.specDetail ?? first.dimensions,
    qty: members.length, iconKind: first.iconKind!, partIds: members.map((part) => part.id),
    isHardware: first.category === 'hardware',
  };
});
const inventory = new Map(checklist.map((item) => [item.id, item]));
const tools = [
  { id: 'allen', name: '内六角扳手', iconKind: 'allen-key', required: true, workaround: '可用同规格的短柄内六角扳手。' },
  { id: 'mallet', name: '橡胶锤', iconKind: 'hammer', required: false, workaround: '木销可先用手压入，较紧时隔废木轻敲。' },
  { id: 'level', name: '水平尺', iconKind: 'spirit-level', required: false, workaround: '可用手机水平仪检查柜体是否放平。' },
];
function callout(item: UnpackChecklistItem, part: PartSpec, unpack: boolean): StageCallout {
  const pos = [...(unpack ? part.unpackPos! : part.assembledPos)] as Vec3;
  if (unpack && part.id.includes('-bin-')) pos[1] += 0.02;
  if (!unpack && part.category === 'frame') pos[2] += D / 2;
  return { id: item.id, text: item.code!, sub: item.name, pos, partIds: item.partIds };
}
const disassemblyTips = [
  '要翻转底板时双手握住板边，先检查凸出的五金是否取净。',
  '紧销留在原孔，包裹时用软垫护住露出的一端。',
  '两人配合时，一人托住立板，另一人扶稳相邻板件。',
  '放下顶板时让孔位朝上，避免碰断残留的木销。',
  '先抽空储物盒并解除墙面防倾固定，两人将空柜背面朝下垫软放平。',
  '盒子将要离开轨道时托住盒底，防止一端掉下来。',
  '先清空各格储物盒，再按从上到下的顺序取出。',
];
const minutes = [32, 30, 25, 20, 13, 5, 3];
const stepByPart = new Map(model.parts.map((part) => [part.id, part]));
model.steps.forEach((step, i) => {
  const partsAtStep = step.partIds.map((id) => stepByPart.get(id)!);
  const codes = [...new Set(partsAtStep.map(({ partCode }) => partCode!))];
  const needs: StepNeedItem[] = codes.map((code) => {
    const { name, spec, iconKind } = inventory.get(code)!;
    const ids = partsAtStep.filter((part) => part.partCode === code).map(({ id }) => id);
    return { code, name, spec, iconKind, qty: String(ids.length), highlightPartIds: ids };
  });
  const stepTool = tools[i === 4 ? 0 : 1];
  if ([1, 3, 4].includes(i)) needs.push({ name: stepTool.name, iconKind: stepTool.iconKind, qty: '1' });
  step.needItems = needs;
  step.estimatedMinutesLeft = minutes[i];
  step.disassembleTip = disassemblyTips[i];
  step.callouts = codes.map((code) => {
    const members = partsAtStep.filter((part) => part.partCode === code);
    return callout({ ...inventory.get(code)!, partIds: members.map(({ id }) => id) }, members[0], false);
  });
  step.cameraTarget = [0, i < 2 ? 0.045 : 0.42, 0];
  step.cameraPos = i < 2 ? [0.71, 0.94, 1.43] : [0.72, 1.18, 1.92];
  if (i === 4) {
    step.stagePose = { pos: [0, D / 2, 0], rot: [-quarter, 0, 0] };
    step.cameraPos = [0.86, 1.53, 1.41];
    step.cameraTarget = [0, D / 2, -H / 2];
    step.caution = { icon: 'two-people', text: '两人托稳柜框，将柜背朝下垫在纸板上，便于从底部拧螺钉。' };
  }
});
for (const task of model.buildTasks) task.guideStepIndex = stepByPart.get(task.primaryPartId)!.stepIndex;

export const trofastModel = {
  ...model,
  prepGuide: {
    floorSpace: '约 3 × 2 米平整空地',
    people: '建议 2 人，一人扶板、一人对孔',
    tools, checklist,
    unpackCameraPos: [0.25, 5.08, 2.31] as Vec3,
    unpackCameraTarget: [0.01, 0, -0.04] as Vec3,
    unpackCallouts: checklist.map((item) => callout(item, stepByPart.get(item.partIds[0])!, true)),
    notInBoxNote: '如按实物搭建，请按柜框随附说明完成墙面防倾固定，再装储物盒。墙面用螺钉与膨胀件需按墙体选配。',
  },
};
