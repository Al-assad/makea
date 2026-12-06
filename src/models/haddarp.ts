import * as THREE from 'three';
import { createBeveledBoard, createRoundedRectShape } from '../three/materials';
import { buildPanelPart, createPanelGeometry, type Outline, type PanelBore } from './panelGeometry';
import { socketScrew, stoolAssembly, zero, type Surface } from './kyrre';
import { focus } from './basingenStep';
import type { FurnitureModelDefinition, PartSpec, Vec3 } from '../types/furniture';

const kit = stoolAssembly('haddarp', 0.47);
const graphite: Surface[1] = [0x323331, true];
const signs = [-1, 1] as const;
const frames: PartSpec[] = [],
  braces: PartSpec[] = [],
  treads: PartSpec[] = [],
  bolts: PartSpec[][] = [[], []],
  feet: PartSpec[] = [];
const axisX = 0.2015,
  mid = 0.222;
const landings = [
  { y: 0.228, z: 0.115, depth: 0.208, offset: 0.067 },
  { y: 0.459, z: -0.106, depth: 0.226, offset: 0.078 },
];
function rounded(w: number, d: number, r: number): Outline {
  const points = createRoundedRectShape(w, d, r).getPoints(12);
  if (points[0].distanceToSquared(points[points.length - 1]) < 1e-12) points.pop();
  return points.map((p) => [p.x, p.y]);
}
function oakPanel(id: string, level: number) {
  const { depth, offset } = landings[level];
  const bores: PanelBore[] = [];
  for (const side of signs)
    for (const end of signs) {
      bores.push({
        axis: 'y',
        side: -1,
        mouth: [side * axisX, -0.011, end * offset],
        profile: [
          [0, 0.0034],
          [0.013, 0.0033],
          [0.013, 0],
        ],
      });
    }
  const geometry = createPanelGeometry(rounded(0.438, depth, 0.014), 0.022, bores, {
    bevel: 0.0015,
    faceOutline: rounded(0.435, depth - 0.003, 0.0125),
    throughSlot: level ? rounded(0.097, 0.026, 0.0128) : undefined,
  });
  // Project the ash-coloured grain across the solid panel and its rounded ends.
  const pos = geometry.getAttribute('position'),
    uv = geometry.getAttribute('uv');
  for (let k = 0; k < pos.count; k++) uv.setXY(k, pos.getX(k) * 2.6, (pos.getZ(k) + 0.45 * pos.getY(k)) * 4);
  const n = 96,
    texels = new Uint8Array(n * n * 4);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = i / n,
        z = j / n,
        a = Math.PI * 2;
      const growth = Math.sin(a * (z * 18 + 0.32 * Math.cos(x * a) + 0.14 * Math.sin((x + z) * a)));
      const pore = Math.pow(Math.max(0, growth), 7);
      const tone = 249 - 21 * pore - 3 * Math.sin(z * 4 * a);
      texels.set([tone, tone - 1, tone - 3, 255], 4 * (j * n + i));
    }
  const map = new THREE.DataTexture(texels, n, n);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.colorSpace = THREE.SRGBColorSpace;
  map.needsUpdate = true;
  return buildPanelPart(
    id,
    geometry,
    new THREE.MeshStandardMaterial({ color: 0xd7aa77, roughness: 0.55, map }),
    new THREE.LineBasicMaterial({ color: 0x7f684f, transparent: true, opacity: 0.25 }),
  );
}
function member(y1: number, z1: number, y2: number, z2: number, width = 0.022): THREE.BufferGeometry {
  const a = new THREE.Vector3(0, y1 - mid, z1),
    b = new THREE.Vector3(0, y2 - mid, z2),
    delta = b.clone().sub(a);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.clone().normalize());
  return createBeveledBoard(width, delta.length() + 0.002, width, 0.0024, 0.0007)
    .applyQuaternion(q)
    .translate(0, (a.y + b.y) / 2, (a.z + b.z) / 2);
}
for (const [i, side] of signs.entries()) {
  frames.push(
    kit.piece(
      'side-' + i,
      'A',
      '阶梯形侧架',
      'frame',
      '约 45 × 43 cm',
      '黑色涂层钢',
      'frame-left',
      [side * axisX, mid, 0],
      zero,
      [side * 0.155, -0.03, 0],
      [-0.43 + i * 0.48, 0.015, -0.21],
      [0, 0, Math.PI / 2],
      () => {
        const path = [
          [0.008, 0.2],
          [0.206, 0.187],
          [0.206, 0.027],
          [0.437, -0.022],
          [0.437, -0.187],
          [0.008, -0.201],
        ];
        const geos: Surface[] = [];
        for (let j = 1; j < path.length; j++) {
          const [y, z] = path[j - 1],
            [yy, zz] = path[j];
          geos.push([member(y, z, yy, zz, y === yy ? 0.021 : 0.022), graphite]);
        }
        return geos;
      },
    ),
  );
  for (const [j, sz] of signs.entries())
    feet.push(
      kit.piece(
        'foot-' + i + '-' + j,
        'E',
        '方管防滑脚垫',
        'hardware',
        '24 × 24 mm',
        '弹性体',
        'foot',
        [side * axisX, 0.005, sz * 0.201],
        zero,
        [side * 0.17, -0.095, sz * 0.096],
        [-0.12 + (i * 2 + j) * 0.053, 0.005, 0.51],
        zero,
        () => [
          [createBeveledBoard(0.024, 0.01, 0.024, 0.003, 0.0006), [0x333331]],
          [createBeveledBoard(0.018, 0.009, 0.018, 0.002, 0.0006).translate(0, 0.007, 0), [0x393936]],
        ],
      ),
    );
}
for (const [i, { y, z, depth, offset }] of landings.entries()) {
  // Recess the narrow brace directly below each landing.
  braces.push(
    kit.piece(
      'tie-' + i,
      'B',
      '横向连接杆',
      'rail',
      '连接左右侧架',
      '黑色涂层钢',
      'rail-hole',
      [0, y - 0.025, z],
      zero,
      [0, -0.09, i ? -0.105 : 0.105],
      [0.3, 0.011, 0.2 + i * 0.038],
      zero,
      () => [[createBeveledBoard(0.401, 0.018, 0.018, 0.002, 0.0007), graphite]],
    ),
  );
  treads.push(
    kit.piece(
      'tread-' + i,
      i ? 'D' : 'C',
      i ? '带提手槽上踏板' : '下踏板',
      'step',
      '438 × ' + Math.round(depth * 1000) + ' × 22 mm',
      '实木',
      'step-top',
      [0, y, z],
      zero,
      [0, 0.1 + i * 0.075, i ? -0.13 : 0.105],
      [-0.34, 0.011, 0.147 + i * 0.226],
      zero,
      (id) => oakPanel(id, i),
    ),
  );
  for (const sx of signs)
    for (const [j, sz] of signs.entries()) {
      const x = sx * axisX,
        zz = z + sz * offset,
        index = bolts[i].length;
      const s = kit.piece(
        'bolt-' + i + '-' + index,
        'F',
        '内六角固定螺钉',
        'hardware',
        'M6 × 35 mm',
        '镀锌钢',
        'screw',
        [x, y - 0.035, zz],
        zero,
        [sx * 0.117, -0.13, j ? 0.075 : -0.075],
        [0.16 + index * 0.053, 0.007, 0.37 + i * 0.053],
        [Math.PI / 2, 0, 0],
        (id) => socketScrew(id, 0.035),
      );
      s.screwAxis = 'y';
      bolts[i].push(s);
    }
}
const sidePose = { pos: [mid, 0.213, 0] as Vec3, rot: [0, 0, Math.PI / 2] as Vec3 };
const s0 = kit.step('侧放阶梯框架', '将左右侧架按台阶方向摆放，低阶均朝前。', '分开左右侧架，护住外缘涂层。', '让两条后腿在同一侧。', frames, false, {
  ...focus(frames[0], 2, '两个水平支承面分属不同高度', '用纸箱或软垫托住侧架。'),
  stagePose: sidePose,
});
kit.task(s0, '定位左右阶梯架', frames, 'snap');
const s1 = kit.step('连接两根横向杆', '将横杆放进相同高度的两侧支承面之间。', '沿横向抽离连接杆。', '横杆两端抵住侧架内侧。', braces, false, {
  ...focus(braces[0], 2, '端部贴合侧架内侧', '凳架合拢时留意指尖。'),
  stagePose: sidePose,
});
for (const [i, brace] of braces.entries()) kit.task(s1, '放入' + (i ? '高' : '低') + '阶横杆', [brace], 'snap');
for (const [i, tread] of treads.entries()) {
  const s = kit.step(
    i ? '安放带提手槽的上踏板' : '安放下踏板',
    '将实木踏板底面的预钻孔对准侧架，从下方带入四颗内六角螺钉。',
    '托住踏板，交叉松开四个紧固点后取下。',
    '先让四个孔位全部咬合，再对角收紧。',
    [tread, ...bolts[i]],
    false,
    {
      ...focus(bolts[i][0], 4, '螺钉从支承管下方进入踏板', '螺钉接触管壁后避免继续猛拧。', 'cam-bolt'),
      usesAllenKey: true,
      stagePose: sidePose,
    },
  );
  kit.task(s, '对准' + tread.name, [tread], 'snap');
  kit.task(s, '紧固第一对角', [bolts[i][0], bolts[i][3]], 'screw');
  kit.task(s, '紧固另一对角', [bolts[i][1], bolts[i][2]], 'screw');
}
const pads = kit.step('装好四个脚垫', '将脚垫的小凸台按入管脚，两端边缘应当贴平。', '沿管轴拔下脚垫。', '宽底面朝地面。', feet, false, {
  ...focus(feet[0], 4, '防滑垫包住方管底面', '翻正前检查四个脚端均已包覆。'),
  stagePose: sidePose,
});
kit.task(pads, '压好四个方管脚垫', feet, 'click-latch');
kit.step(
  '扶正踏脚凳',
  '托住上下踏板，将四脚落到平地，再检查提手槽与踏板边缘。',
  '握住侧架将踏脚凳放回软垫上。',
  '从正上方能看见手提槽完全贯通。',
  [treads[1]],
  false,
  focus(treads[1], 1, '中央长圆孔贯穿上踏板', '确认踏板贴合、脚垫均匀着地后再踩踏。'),
  true,
);
export const haddarpModel: FurnitureModelDefinition = kit.finish({
  id: 'ikea-00600709',
  series: 'HADDARP',
  cnName: '哈达尔普 踏脚凳',
  articleNumber: '006.007.09',
  category: 'stool',
  categoryLabel: '双阶踏脚凳',
  dimensions: '43.8 × 43.8 × 47 cm',
  subtitle: '实木踏板与黑色阶梯架',
  materialSummary: '实木、涂层钢、镀锌钢及弹性体脚垫',
  difficulty: '轻松',
  estimatedMinutes: 12,
  tagline: '两层实木踏板从前向后升高，上阶的长圆提手槽方便挪动。',
  swatchHex: '#C49B6D',
  floorRingRadius: 0.39,
  defaultCameraPos: [0.78, 0.68, 0.95],
  defaultCameraTarget: [0, 0.24, 0],
  heroCameraPos: [0.72, 0.67, 0.89],
  heroCameraTarget: [0, 0.24, 0],
});
haddarpModel.prepGuide!.unpackCameraPos = [0, 2.21, 0.93];
