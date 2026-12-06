import * as THREE from 'three';
import { createRoundedRectShape, createBeveledBoard } from '../three/materials';
import { extrude, stoolAssembly, zero, type Surface } from './kyrre';
import { focus } from './basingenStep';
import type { FurnitureModelDefinition, PartSpec, Vec3 } from '../types/furniture';

const kit = stoolAssembly('bursjon', 0.503);
const shell: Surface[1] = [0xefeee7],
  rim: Surface[1] = [0xf8f7f1],
  rubber: Surface[1] = [0xb8b9b1];
const quarter = Math.PI / 2;
const lowerY = 0.106,
  upperY = 0.503,
  centerY = (lowerY + upperY) / 2;
const height = upperY - lowerY;
const cornerRadius = 0.051;
const width = 0.552,
  depth = 0.332;
const legs: PartSpec[] = [],
  pads: PartSpec[] = [];

function roundedRing(w: number, d: number, r: number, wall: number, h: number) {
  const outer = createRoundedRectShape(w, d, r);
  outer.holes.push(new THREE.Path(createRoundedRectShape(w - wall * 2, d - wall * 2, r - wall).getPoints(14)));
  return extrude(outer, h, 0.00055).rotateX(-quarter);
}
function taper(g: THREE.BufferGeometry) {
  // All four wall panels and their curved returns share the same mould draft.
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const t = THREE.MathUtils.clamp(p.getY(i) / height + 0.5, 0, 1);
    const factor = 0.889 + 0.111 * t;
    p.setXYZ(i, p.getX(i) * factor, p.getY(i), p.getZ(i) * factor);
  }
  g.computeVertexNormals();
  return g;
}
function ventilatedWall(span: number, columns: number, turn: number, offset: number) {
  const panel = new THREE.Shape();
  panel.moveTo(-span / 2, -height / 2);
  panel.lineTo(span / 2, -height / 2);
  panel.lineTo(span / 2, height / 2);
  panel.lineTo(-span / 2, height / 2);
  panel.closePath();
  // Each narrow opening passes through the full wall, including its moulded reveal.
  for (let row = 0; row < 2; row++)
    for (let col = 0; col < columns; col++) {
      const center = (col - (columns - 1) / 2) * 0.03 + (row === 1 ? 0.003 : 0);
      const slot = createRoundedRectShape(0.0085, 0.048, 0.0042)
        .getPoints(9)
        .map((p) => new THREE.Vector2(p.x + center, p.y - height * 0.31 + row * 0.058));
      panel.holes.push(new THREE.Path(slot));
    }
  return taper(new THREE.ExtrudeGeometry(panel, { depth: 0.004, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, offset - 0.004).rotateY(turn));
}
function cornerWall(sx: number, sz: number) {
  const start = sx === 1 ? (sz === 1 ? 0 : 3 * quarter) : sz === 1 ? quarter : 2 * quarter;
  const shape = new THREE.Shape();
  // XZ coordinates are obtained by turning the XY section about X.
  shape.absarc(0, 0, cornerRadius, start, start + quarter, false);
  shape.absarc(0, 0, cornerRadius - 0.004, start + quarter, start, true);
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false, curveSegments: 18 })
    .rotateX(quarter)
    .translate(sx * (width / 2 - cornerRadius), height / 2, sz * (depth / 2 - cornerRadius));
  return taper(g);
}
const bin = kit.piece(
  'vented-bin',
  'A',
  '圆角通风底筒',
  'frame',
  '约 55 × 33 × 40 cm',
  '模塑聚丙烯',
  'frame',
  [0, centerY, 0],
  zero,
  [0, 0.04, 0],
  [-0.39, centerY - lowerY + 0.02, 0],
  zero,
  () => {
    const parts: Surface[] = [];
    for (const yaw of [0, Math.PI]) parts.push([ventilatedWall(width - 2 * cornerRadius, 13, yaw, depth / 2), shell]);
    for (const yaw of [quarter, -quarter]) parts.push([ventilatedWall(depth - 2 * cornerRadius, 7, yaw, width / 2), shell]);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push([cornerWall(sx, sz), shell]);
    // Closed base and a small rounded bead on the lip stiffen the open-topped bucket.
    parts.push([createBeveledBoard(width * 0.889, 0.008, depth * 0.889, cornerRadius * 0.889, 0.0015).translate(0, -height / 2 + 0.002, 0), shell]);
    parts.push([roundedRing(width + 0.003, depth + 0.003, cornerRadius + 0.0015, 0.006, 0.005).translate(0, height / 2 - 0.003, 0), rim]);
    for (const x of [-0.19, 0.19])
      for (const z of [-0.096, 0.096]) {
        parts.push([roundedRing(0.046, 0.045, 0.009, 0.004, 0.019).translate(x, -height / 2 - 0.008, z), shell]);
      }
    return parts;
  },
);

function shortFoot() {
  const foot = extrude(createRoundedRectShape(0.045, 0.044, 0.01), 0.103, 0.0018).rotateX(-quarter);
  const p = foot.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const scale = 0.76 + 0.24 * THREE.MathUtils.clamp(p.getY(i) / 0.103 + 0.5, 0, 1);
    p.setXYZ(i, p.getX(i) * scale, p.getY(i), p.getZ(i) * scale);
  }
  foot.computeVertexNormals();
  return foot;
}
for (const [i, [sx, sz]] of (
  [
    [1, 1],
    [-1, 1],
    [-1, -1],
    [1, -1],
  ] as const
).entries()) {
  const x = sx * 0.19,
    z = sz * 0.096;
  legs.push(
    kit.piece(
      'short-leg-' + i,
      'B',
      '短锥形支脚',
      'leg',
      '约 104 mm',
      '模塑聚丙烯',
      'leg',
      [x, 0.056, z],
      zero,
      [sx * 0.12, -0.08, sz * 0.08],
      [0.13 + i * 0.093, 0.023, 0.21],
      [quarter, 0, 0],
      () => {
        const neck = createBeveledBoard(0.036, 0.012, 0.035, 0.006, 0.001).translate(0, 0.054, 0);
        return [
          [shortFoot(), shell],
          [neck, shell],
        ];
      },
    ),
  );
  pads.push(
    kit.piece(
      'pad-' + i,
      'C',
      '脚底缓冲垫',
      'hardware',
      '34 × 33 mm',
      '热塑弹性体',
      'foot',
      [x, 0.0016, z],
      zero,
      [sx * 0.15, -0.142, sz * 0.1],
      [0.14 + i * 0.078, 0.002, 0.33],
      zero,
      () => [[createBeveledBoard(0.034, 0.0032, 0.033, 0.008, 0.00065), rubber]],
    ),
  );
}
const lidY = 0.511;
const lid = kit.piece(
  'lid',
  'D',
  '内凹提手座盖',
  'panel',
  '560 × 340 × 18 mm',
  '模塑聚丙烯',
  'step-top',
  [0, lidY, 0],
  zero,
  [0, 0.22, 0.045],
  [0.27, 0.017, -0.13],
  zero,
  () => {
    const top = createRoundedRectShape(0.556, 0.336, 0.054);
    const grip = createRoundedRectShape(0.092, 0.025, 0.012).getPoints(16);
    top.holes.push(new THREE.Path(grip.map((p) => new THREE.Vector2(p.x, p.y - 0.095))));
    const seat = extrude(top, 0.013, 0.002).rotateX(quarter);
    const underRim = roundedRing(0.539, 0.32, 0.046, 0.004, 0.011).translate(0, -0.01, 0);
    const handleRim = roundedRing(0.105, 0.038, 0.017, 0.005, 0.006).translate(0, -0.009, -0.095);
    return [
      [seat, rim],
      [underRim, shell],
      [handleRim, shell],
    ];
  },
);

const posture = kit.step(
  '倒放储物筒',
  '将开口朝下放在干净软垫上，找出底部的四个支脚插座。',
  '托住筒身侧面，扶正并收好。',
  '插座分布在筒底四个圆角的内侧。',
  [bin],
  true,
  focus(bin, 1, '底面下方的矩形插座接收短脚', '在干净的纸箱上操作，保护桶口圆边。', 'shelf-pin', [0.19, 0.103, 0.096]),
);
kit.task(posture, '倒放底筒', [bin], 'snap');
for (const [row, pair] of [legs.slice(0, 2), legs.slice(2)].entries()) {
  const end = row ? '后' : '前';
  const step = kit.step(
    '装好' + end + '侧支脚',
    '将两支短脚较粗的一端对准底筒插座，依次推入。',
    '支托底筒，沿插座方向取下短脚。',
    '脚肩抵住插座，圆角方向保持一致。',
    pair,
    true,
    focus(pair[0], 2, '插榫比支脚肩部窄一圈', '扶稳筒身后再压入支脚。'),
  );
  for (const [i, part] of pair.entries()) kit.task(step, '插入' + end + '侧第' + (i + 1) + '支短脚', [part], 'snap');
}
const soles = kit.step(
  '压合脚底缓冲垫',
  '将缓冲垫贴入脚底轮廓，沿外缘压平。',
  '从模型脚底分离缓冲垫。',
  '垫边与脚底圆角一致。',
  pads,
  true,
  focus(pads[0], 4, '缓冲垫位于支脚正下方', '四个垫面应当平整。'),
);
kit.task(soles, '压紧前侧两个脚垫', pads.slice(0, 2), 'click-latch');
kit.task(soles, '压紧后侧两个脚垫', pads.slice(2), 'click-latch');
const open = kit.step(
  '扶正，拿起带提手的座盖',
  '四脚落地后，通过提手孔提起座盖，观察内侧止口与通风筒腔。',
  '握住提手，将座盖从筒口提开。',
  '操作时手指离开座盖与筒口的接触边。',
  [lid],
  false,
  {
    ...focus(lid, 1, '座盖内缘扣在筒口内侧', '放盖时托住另一侧边缘，避免夹手。'),
    callouts: [{ id: lid.id, text: 'D', sub: lid.name, pos: [0, 0.62, -0.155], partIds: [lid.id] }],
    loupe: { kind: 'shelf-pin', anchorPos: [0, 0.62, -0.155], caption: '提手与座盖一体成型' },
    partOverrides: { [lid.id]: { pos: [0, 0.62, -0.155], rot: [-0.66, 0, 0] } },
  },
);
kit.task(open, '提起座盖，查看储物空间', [lid], 'snap');
kit.step(
  '放平座盖',
  '将止口放入筒口，轻压四边检查是否贴合。',
  '握住提手让座盖脱离筒口。',
  '盖面平稳后再使用。',
  [lid],
  false,
  focus(lid, 1, '座盖四周与桶口均匀贴合', '座盖未完全落座时不要坐下。'),
  true,
);
export const bursjonModel: FurnitureModelDefinition = kit.finish({
  id: 'ikea-00618375',
  series: 'BURSJÖN',
  cnName: '波斯昂 储物凳',
  articleNumber: '006.183.75',
  category: 'stool',
  categoryLabel: '储物凳',
  dimensions: '56 × 34 × 52 cm',
  subtitle: '白色通风桶身与提手座盖',
  materialSummary: '聚丙烯筒身、座盖及短脚',
  difficulty: '轻松',
  estimatedMinutes: 8,
  tagline: '提起宽座盖便能看到整个储物腔，筒壁下部排着两行通风孔。',
  swatchHex: '#EEEDE6',
  floorRingRadius: 0.43,
  defaultCameraPos: [0.84, 0.72, 0.98],
  defaultCameraTarget: [0, 0.255, 0],
  heroCameraPos: [0.79, 0.65, 0.93],
  heroCameraTarget: [0, 0.25, 0],
});
bursjonModel.prepGuide!.tools = [{ id: 'mat', name: '保护软垫', iconKind: 'blanket', required: false, workaround: '将包装纸箱铺平也能保护桶口。' }];
bursjonModel.prepGuide!.unpackCameraPos = [0, 2.08, 0.98];
