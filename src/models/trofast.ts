import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createRoundedRectShape } from '../three/materials';
import { FurnitureKit, pair, section, sideTravel, solidBox } from './fjallbo';

const W = 0.990, D = 0.440, H = 0.550;
const T = 0.019;
const BAY = (W - T * 4) / 3;
const kit = new FurnitureKit('trofast', '暖哑光白柜体 · 白色聚丙烯');
const white = 'matteWhite';
const PAD = 0.004, BASE_TOP = 0.069;
const firstBay = -W / 2 + T + BAY / 2;
const bays = Array.from({ length: 3 }, (_, i) => firstBay + i * (BAY + T));

const base = kit.board('base', '暖白底板', [W, T, D], [0, BASE_TOP - T / 2, 0], white,
  { material: '暖哑光白饰面', explodeOffset: [0, -0.13, 0], approachOffset: [0, -0.085, 0] });
const top = kit.board('top', '暖白顶板', [W, T, D], [0, H - T / 2, 0], white,
  { material: '暖哑光白饰面', explodeOffset: [0, 0.19, 0] });
const uprightXs = Array.from({ length: 4 }, (_, i) => (i - 1.5) * (BAY + T));
const uprights = uprightXs.map((x, i) => kit.board(`upright-${i}`, ['左侧板', '左中隔板', '右中隔板', '右侧板'][i],
  [T, H - T - BASE_TOP, D], [x, (H - T + BASE_TOP) / 2, 0], white, {
    ...sideTravel(i < 2 ? -1 : 1), category: 'frame', material: '暖哑光白饰面', approachOffset: [0, 0.12, 0],
    tip: '木销孔在侧板上下边。让滑轨的带扣平面朝向储物盒。',
  }));

const bottomPins = uprights.map((board, i) => kit.dowel(`base-dowel-${i}`, base, board,
  [board.spec.assembledPos[0], 0, 0.115], true));
const topPins = uprights.map((board, i) => kit.dowel(`top-dowel-${i}`, board, top,
  [board.spec.assembledPos[0], 0, -0.115], true));
const locks = [base, top].map((cap, row) => uprights.map((board, i) => kit.screw(
  `screw-${row}-${i}`, cap, board, [board.spec.assembledPos[0], 0, row ? 0.119 : -0.119], 'y', pair[row],
)));

const PLINTH = BASE_TOP - T - PAD;
const kickRails = pair.map((end, i) => kit.board(`kick-${i}`, i ? '齐平前踢脚板' : '后部底座撑条',
  [W, PLINTH, T], [0, PAD + PLINTH / 2, end * (D - T) / 2], white,
  { category: 'rail', iconKind: 'rail-pair', approachOffset: [0, 0, end * 0.09] }));
const pads = pair.flatMap((side, i) => pair.map((end, j) => kit.shape(`pad-${i}-${j}`, '白色防滑脚垫',
  [0.034, PAD, 0.017], [side * 0.18, PAD / 2, end * (D - T) / 2], 'plasticLight',
  () => [solidBox([0.034, PAD, 0.017])], {
    category: 'hardware', iconKind: 'foot', material: '白色防滑脚垫',
    approachOffset: [0, -0.048, 0], explodeOffset: [0, -0.077, 0], trayGroup: 'small-pads',
  })));
const fascias = bays.map((x, i) => kit.board(`fascia-${i}`, `${['左', '中', '右'][i]}列顶部前封沿`,
  [BAY, 0.045, T], [x, H - T - 0.0225, (D - T) / 2], white,
  { category: 'rail', iconKind: 'rail-pair', approachOffset: [0, 0, 0.115], explodeOffset: [0, 0.076, 0.15] }));
const runnerYs = [0.215, 0.326, 0.449];
const BIN_DEPTH_Y = runnerYs[2] - BASE_TOP - 0.075;

const runnerW = 0.014;
const runnerD = 0.403;
const runnerZ = -0.006;
const runnerH = 0.019;
const runners = runnerYs.map((y, row) => bays.flatMap((x, col) => pair.map((sign, side) => {
  const railX = x + sign * (BAY / 2 - runnerW / 2);
  return kit.shape(`runner-${row}-${col}-${side}`, `${['左', '中', '右'][col]}列${['下', '中', '上'][row]}层${side ? '右' : '左'}滑轨`,
    [runnerW, runnerH, runnerD], [railX, y, runnerZ], 'matteWhite', () => [
      solidBox([runnerW, 0.004, runnerD], [0, -0.002, 0]),
      solidBox([0.004, 0.009, runnerD], [sign * (runnerW - 0.004) / 2, 0.0045, 0]),
      solidBox([0.008, 0.004, runnerD], [sign * (runnerW - 0.008) / 2, 0.011, 0]),
      solidBox([0.003, 0.004, 0.009], [-sign * 0.003, 0.002, -(runnerD - 0.009) / 2]),
    ], {
      category: 'hardware', iconKind: 'rail-pair', material: '白色聚丙烯滑轨',
      trayGroup: 'plastic-runners', explodeOffset: [-sign * 0.054, 0.06, 0.075],
      approachOffset: [-sign * 0.055, 0, 0], tip: '宽挂边向下，较短止挡朝柜后。',
      disassembleTip: '先抽出盒子，再按住卡槽把塑料滑轨向内取下。',
    });
})));

function binGeometry(h: number): THREE.BufferGeometry {
  const w = BAY - 0.010;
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

const boxes = bays.map((x, i) => kit.shape(`bin-${i}`, `${['左', '中', '右'][i]}列白色深储物盒`,
  [BAY - 0.010, BIN_DEPTH_Y + 0.007, 0.411], [x, runnerYs[2], 0.002],
  'matteWhite', () => [{ geometry: binGeometry(BIN_DEPTH_Y) }], {
    iconKind: 'cube', material: '暖哑光白聚丙烯 · 翻边挂沿',
    explodeOffset: [0, 0, 0.26 + 0.055 * i], approachOffset: [0, 0, 0.36],
    tip: '双手托住上方翻边，将两侧挂沿同时搭在顶层轨道上。',
    disassembleTip: '清空后握住翻边，水平拉出储物盒。',
  }));

kit.stage('扣脚垫并合上齐平底座', '压入四只脚垫，让前踢脚板与白柜前沿齐平，再放下底板。',
  '托住底板及踢脚板，最后取下四只脚垫。', '先找平底座，白色踢脚板朝前。',
  section(pads, 'click-latch'), section(kickRails, 'snap', 'y'), section(base, 'snap', 'x'));
kit.stage('敲入底部木销', '朝底板孔轴轻敲四枚木销，露出上半段。', '拔出松动木销，紧销可留在孔内保护。', '木销偏斜时先拔出重对。', section(bottomPins, 'tap-hammer'));
kit.stage('对齐侧板和隔板', '依次放下外侧板与两块中隔板，分出宽度相同的三列。', '扶住白色侧板与隔板，沿木销方向抬离。', '各列前沿对齐。',
  section([uprights[0], uprights[3]], 'snap', 'x'), section(uprights.slice(1, 3), 'snap', 'y'));
kit.stage('装好三道前封沿和顶板', '先敲入顶端木销，再放好各列前挡条，最后压合暖白顶板。', '平抬顶板后向前取出三道前挡条，再收顶部木销。', '三列前挡条下边沿保持平齐。',
  section(topPins, 'tap-hammer'), section(fascias, 'snap', 'y'), section(top, 'snap', 'x'));
kit.stage('锁紧柜框', '交替旋紧底板和顶板的螺丝，确认柜框方正。', '柜体清空后，松开顶部和底部螺丝。', '木销孔错位时先重新找正。',
  ...locks.map((row, i) => section(row, 'screw', undefined, i ? '锁紧顶板' : '锁紧底板')));
kit.stage('扣合三层白色滑轨', '从下到上扣入各列左右滑轨，止挡朝柜后。', '取出深盒后，按住卡扣并将滑轨向列内取下。', '中、下两层保持空置，上层承托盒口挂沿。',
  ...runners.map((row, i) => section(row, 'click-latch', undefined, `扣合第 ${i + 1} 层滑轨`)));
kit.stage('将三只深盒推入顶层滑轨', '托住白色翻边，从前方逐列水平推入。', '抓住翻边托起盒身，保持水平向外抽出。', '盒底悬在柜底板上方，两边挂沿同时承重。',
  ...boxes.map((bin) => section(bin, 'slide-track')));

export const trofastModel = kit.finish({
  id: 'trofast', series: 'TROFAST', cnName: '舒法特 储物组合', articleNumber: '896.072.03',
  category: 'storage', categoryLabel: '储物组合', dimensions: '99 × 44 × 55 cm',
  subtitle: '暖白三列柜框 · 三只深型白盒', materialSummary: '暖哑光白柜框 · 三层白轨 · 三只白色聚丙烯深盒',
  difficulty: '适中', estimatedMinutes: 30, tagline: '三只深白盒由各列顶层滑轨承托，下方两层白轨清晰可见。',
  swatchHex: '#F3F0E8',
}, [W, H, D]);
