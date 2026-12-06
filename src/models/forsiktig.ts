import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { stoolAssembly, zero, type Surface } from './kyrre';
import { focus } from './basingenStep';
import type { FurnitureModelDefinition, PartSpec, Vec3 } from '../types/furniture';

const kit = stoolAssembly('forsiktig', 0.13);
const porcelain: Surface[1] = [0xf7f5ed],
  turquoise: Surface[1] = [0x68c9c5];
const quarter = Math.PI / 2;
const centerY = 0.065;

// Match the vertices of each rounded perimeter, so the sloping walls flow into the deck.
// The front and rear openings are broad arches; the narrower end openings are shallower.
function perimeter(w: number, d: number, r: number) {
  const pts: THREE.Vector2[] = [];
  for (let corner = 0; corner < 4; corner++) {
    const a = corner * quarter;
    const cx = (corner === 0 || corner === 3 ? 1 : -1) * (w / 2 - r);
    const cz = (corner < 2 ? 1 : -1) * (d / 2 - r);
    for (let j = 0; j <= 10; j++) {
      const t = a + (quarter * j) / 10;
      pts.push(new THREE.Vector2(cx + r * Math.cos(t), cz + r * Math.sin(t)));
    }
    const end = pts[pts.length - 1];
    const next = (corner + 1) % 4;
    const nx = (next === 0 || next === 3 ? 1 : -1) * (w / 2 - r) + r * Math.cos((corner + 1) * quarter);
    const nz = (next < 2 ? 1 : -1) * (d / 2 - r) + r * Math.sin((corner + 1) * quarter);
    for (let j = 1; j < 24; j++) pts.push(new THREE.Vector2(THREE.MathUtils.lerp(end.x, nx, j / 24), THREE.MathUtils.lerp(end.y, nz, j / 24)));
  }
  return pts;
}
function arch(x: number, z: number) {
  const front = Math.max(0, 1 - (x / 0.131) ** 2),
    end = Math.max(0, 1 - (z / 0.073) ** 2);
  return 0.049 * front ** 1.45 + 0.03 * end ** 1.45;
}
function moldedShell() {
  const levels = [
    { w: 0.292, d: 0.161, r: 0.034, y: 0.128, lift: 0 }, // flat upper face
    { w: 0.304, d: 0.173, r: 0.038, y: 0.1265, lift: 0 },
    { w: 0.311, d: 0.179, r: 0.04, y: 0.122, lift: 0 },
    { w: 0.359, d: 0.232, r: 0.046, y: 0.021, lift: 0.78 },
    { w: 0.369, d: 0.239, r: 0.047, y: 0.007, lift: 1 },
    { w: 0.368, d: 0.238, r: 0.0465, y: 0.004, lift: 1 },
    { w: 0.36, d: 0.23, r: 0.043, y: 0.004, lift: 1 },
    { w: 0.355, d: 0.225, r: 0.042, y: 0.018, lift: 0.78 },
    { w: 0.304, d: 0.171, r: 0.036, y: 0.119, lift: 0 },
    { w: 0.294, d: 0.162, r: 0.034, y: 0.122, lift: 0 },
  ];
  const coords: number[] = [],
    indices: number[] = [];
  let count = 0;
  for (const [layer, s] of levels.entries()) {
    const points = perimeter(s.w, s.d, s.r);
    count = points.length;
    for (const p of points) coords.push(p.x, s.y + s.lift * arch(p.x, p.y) - centerY, p.y);
    if (layer === 0) continue;
    for (let i = 0; i < count; i++) {
      const a = (layer - 1) * count + i,
        b = (layer - 1) * count + ((i + 1) % count);
      indices.push(a, b, a + count, b, b + count, a + count);
    }
  }
  for (const [layer, reverse] of [
    [0, true],
    [levels.length - 1, false],
  ] as const) {
    const hub = coords.length / 3;
    coords.push(0, levels[layer].y - centerY, 0);
    for (let i = 0; i < count; i++) {
      const a = layer * count + i,
        b = layer * count + ((i + 1) % count);
      indices.push(hub, reverse ? b : a, reverse ? a : b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(coords, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

const body = kit.piece(
  'shell',
  'A',
  '拱形凳壳',
  'frame',
  '370 × 240 × 128 mm',
  '聚丙烯',
  'frame',
  [0, centerY, 0],
  zero,
  [0, 0.095, 0],
  [-0.25, centerY, -0.03],
  zero,
  () => [[moldedShell(), porcelain]],
);
const dotBands: PartSpec[] = [],
  treads: PartSpec[] = [];
for (let row = 0; row < 4; row++) {
  const stagger = row % 2 === 0,
    count = stagger ? 11 : 10,
    z = (row - 1.5) * 0.034;
  const profile = [
    [0, -0.00075],
    [0.0088, -0.00075],
    [0.0087, 0.00015],
    [0.0082, 0.0007],
    [0.0069, 0.001],
    [0, 0.001],
  ];
  dotBands.push(
    kit.piece(
      'dot-row-' + row,
      'B',
      '波点包胶区',
      'panel',
      '交错排列的圆形防滑触点',
      '热塑弹性体',
      'panel-wide',
      [0, 0.129, z],
      zero,
      [0, 0.042 + row * 0.01, z * 1.4],
      [0.19, 0.002, -0.15 + row * 0.066],
      zero,
      () => {
        const geos = Array.from({ length: count }, (_, index) => {
          const x = (index - (count - 1) / 2) * 0.0255;
          return new THREE.LatheGeometry(
            profile.map(([r, y]) => new THREE.Vector2(r, y)),
            24,
          ).translate(x, 0, 0);
        });
        const g = mergeGeometries(geos);
        geos.forEach((part) => part.dispose());
        return [[g, turquoise]];
      },
    ),
  );
}
for (const [i, [sx, sz]] of (
  [
    [1, 1],
    [-1, 1],
    [-1, -1],
    [1, -1],
  ] as const
).entries()) {
  // Rubber follows the entire corner and returns along the two adjacent straight edges.
  const cx = sx * 0.1375,
    cz = sz * 0.0725;
  const points = new THREE.Shape();
  const radius = 0.044,
    half = 0.0035;
  points.moveTo(radius + half, -0.017);
  points.lineTo(radius + half, 0);
  points.absarc(0, 0, radius + half, 0, quarter, false);
  points.lineTo(-0.016, radius + half);
  points.quadraticCurveTo(-0.02, radius, -0.016, radius - half);
  points.lineTo(0, radius - half);
  points.absarc(0, 0, radius - half, quarter, 0, true);
  points.lineTo(radius - half, -0.017);
  points.quadraticCurveTo(radius, -0.02, radius + half, -0.017);
  const geom = () => {
    const g = new THREE.ExtrudeGeometry(points, {
      depth: 0.0035,
      bevelEnabled: true,
      bevelThickness: 0.00065,
      bevelSize: 0.00065,
      bevelSegments: 2,
      curveSegments: 14,
    });
    g.rotateX(quarter).translate(0, 0.00175, 0);
    // Reflect the geometry with a rotation, preserving outward winding.
    if (sx !== sz) {
      const p = g.getAttribute('position');
      for (let j = 0; j < p.count; j++) {
        const x = p.getX(j);
        p.setX(j, p.getZ(j));
        p.setZ(j, -x);
      }
      g.rotateY(sx < 0 ? Math.PI : 0);
    } else if (sx < 0) g.rotateY(Math.PI);
    g.computeVertexNormals();
    return g;
  };
  treads.push(
    kit.piece(
      'corner-grip-' + i,
      'C',
      '弧形底边防滑条',
      'hardware',
      '贴合凳脚圆角',
      '热塑弹性体',
      'foot',
      [cx, 0.0025, cz],
      zero,
      [sx * 0.08, -0.052, sz * 0.055],
      [-0.36 + i * 0.104, 0.003, 0.2],
      zero,
      () => [[geom(), turquoise]],
    ),
  );
}
const setup = kit.step(
  '查看一体凳壳的底面',
  '将凳壳翻过来，观察两道长拱口和两道较浅的端部拱口。',
  '翻转凳壳，查看包胶与拱形外壁的连接。',
  '较宽的底缘围出四处落地点。',
  [body],
  true,
  focus(body, 1, '圆角外壁由踏面逐渐向外张开', '实物为工厂成型结构；此处展示材料层次。', 'shelf-pin', [0.135, 0.018, 0.114]),
);
kit.task(setup, '倒置观察拱形凳壳', [body], 'snap');
for (const [label, pair] of [
  ['前', treads.slice(0, 2)],
  ['后', treads.slice(2)],
] as const) {
  const s = kit.step(
    '对照' + label + '侧底边包胶',
    '沿圆角观察软胶条，确认两端顺着白色外壁收边。',
    '在分解视图中观察胶条的两段回边。',
    '胶条外弧与脚底外缘齐平。',
    pair,
    true,
    focus(pair[0], 2, '胶条覆盖脚底外弧', '实物胶条与凳体结合，日常清洁时保留原位。'),
  );
  for (const [i, p] of pair.entries()) kit.task(s, '贴合' + label + '侧第' + (i + 1) + '处弧形胶条', [p], 'click-latch');
}
for (const [index, pair] of [dotBands.slice(0, 2), dotBands.slice(2)].entries()) {
  const s = kit.step(
    index ? '补齐前半侧波点' : '翻正并观察后半侧波点',
    '用模型观察成排的软胶圆点怎样略微凸出白色踏面。',
    '在分解视图中分离包胶层，查看交错的圆点排列。',
    '相邻两行错开半个点距。',
    pair,
    false,
    focus(pair[0], 2, '微凸的软胶边缘圆滑过渡到踏面', '保持踏面干净，接触地面前擦净底边。'),
  );
  for (const [i, p] of pair.entries()) kit.task(s, '对齐第' + (2 * index + i + 1) + '排波点', [p], 'snap');
}
export const forsiktigModel: FurnitureModelDefinition = kit.finish({
  id: 'ikea-90591319',
  series: 'FÖRSIKTIG',
  cnName: '福思迪 儿童防滑凳',
  articleNumber: '905.913.19',
  category: 'stool',
  categoryLabel: '儿童踏脚凳',
  dimensions: '37 × 24 × 13 cm',
  subtitle: '白色拱形凳壳与绿松石色波点',
  materialSummary: '聚丙烯凳壳、热塑弹性体包胶',
  difficulty: '轻松',
  estimatedMinutes: 4,
  tagline: '四个圆角承住矮矮的拱形凳壳；踏面和脚底都有一层软胶。',
  swatchHex: '#75C8C4',
  floorRingRadius: 0.27,
  defaultCameraPos: [0.47, 0.31, 0.55],
  defaultCameraTarget: [0, 0.068, 0],
  heroCameraPos: [0.43, 0.26, 0.51],
  heroCameraTarget: [0, 0.064, 0],
});
const prepGuide = forsiktigModel.prepGuide!;
prepGuide.tools = [{ id: 'cloth', name: '软布', iconKind: 'blanket', required: false, workaround: '可用干净毛巾擦拭踏面和底缘。' }];
prepGuide.notInBoxNote = '成品无需家庭装配，模型按凳壳、包胶区与四角底边展示构造。';
prepGuide.floorSpace = '约 0.9 × 0.7 m 的平整地面';
prepGuide.unpackCameraPos = [0, 1.26, 0.6];
for (const step of forsiktigModel.steps) {
  step.cameraPos = [0.47, 0.33, 0.54];
  step.cameraTarget = [0, 0.065, 0];
}
