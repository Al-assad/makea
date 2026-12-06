import * as THREE from 'three';
import { createBeveledBoard } from '../three/materials';
import { cylinder, socketScrew, stoolAssembly, zero, type Surface } from './kyrre';
import type { FurnitureModelDefinition, PartSpec, StepSpec, Vec3 } from '../types/furniture';

// Each focus names the physical feature under the loupe, including steps without fasteners.
export function focus(
  part: PartSpec,
  count: number,
  caption: string,
  warning: string,
  kind: NonNullable<StepSpec['loupe']>['kind'] = 'shelf-pin',
  anchorPos = part.assembledPos,
) {
  return {
    hardwareBadge: { iconKind: part.iconKind!, count, label: part.name },
    loupe: { kind, anchorPos, caption },
    caution: { icon: 'align' as const, text: warning },
  };
}
const kit = stoolAssembly('basingen-step', 0.9);
const graphite: Surface[1] = [0x454646, true],
  charcoal: Surface[1] = [0x454644];
const rubber: Surface[1] = [0x302f30];
const steelSize = 0.012;
const frames: PartSpec[] = [],
  steps: PartSpec[] = [],
  pads: PartSpec[] = [],
  rivets: PartSpec[][] = [[], []],
  bolts: PartSpec[] = [];
function pathTube(points: Vec3[], radius = steelSize) {
  const path = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  return new THREE.TubeGeometry(path, points.length * 9, radius, 18, false);
}
function sidewaysBar(length: number, r: number) {
  return cylinder(r, length, 24).rotateZ(Math.PI / 2);
}
const frameY = 0.201;
for (const [i, side] of ([-1, 1] as const).entries()) {
  const px = side * 0.221;
  frames.push(
    kit.piece(
      'side-' + i,
      'A',
      '阶梯侧架',
      'frame',
      '双支点钢管侧架',
      '粉末涂层钢',
      'frame-left',
      [px, frameY, 0],
      zero,
      [side * 0.16, 0, 0],
      [-0.44 + i * 0.43, 0.016, -0.21],
      [0, 0, Math.PI / 2],
      () => {
        // Front and rear returns form two landings for the tread bosses.
        const route: Vec3[] = [
          [0, 0.013, 0.221],
          [0, 0.16, 0.209],
          [0, 0.181, 0.205],
          [0, 0.19, 0.19],
          [0, 0.19, 0.027],
          [0, 0.196, 0.01],
          [0, 0.212, 0.003],
          [0, 0.367, -0.014],
          [0, 0.381, -0.021],
          [0, 0.386, -0.036],
          [0, 0.386, -0.196],
          [0, 0.38, -0.21],
          [0, 0.367, -0.215],
          [0, 0.013, -0.222],
        ];
        return [[pathTube(route).translate(0, -frameY, 0), graphite]];
      },
    ),
  );
  for (const [j, z] of [0.221, -0.222].entries()) {
    pads.push(
      kit.piece(
        'foot-' + i + '-' + j,
        'G',
        '防滑橡胶脚套',
        'hardware',
        'Ø 31 × 27 mm',
        '热塑弹性体',
        'foot',
        [px, 0.012, z],
        zero,
        [side * 0.13, -0.08, Math.sign(z) * 0.09],
        [0.17 + (i * 2 + j) * 0.053, 0.013, 0.46],
        zero,
        () => {
          const profile = [
            [0, -0.012],
            [0.013, -0.012],
            [0.015, -0.01],
            [0.015, 0.011],
            [0.0137, 0.015],
            [0.012, 0.015],
            [0.012, -0.005],
            [0, -0.005],
          ];
          return [
            [
              new THREE.LatheGeometry(
                profile.map(([r, y]) => new THREE.Vector2(r, y)),
                32,
              ),
              rubber,
            ],
          ];
        },
      ),
    );
  }
}
const landings = [
  { y: 0.205, z: 0.112, d: 0.233 },
  { y: 0.401, z: -0.116, d: 0.237 },
];
for (const [i, { y, z, d }] of landings.entries()) {
  steps.push(
    kit.piece(
      'tread-' + i,
      i ? 'C' : 'B',
      i ? '上阶踏板' : '下阶踏板',
      'step',
      '48 cm 宽防滑踏面',
      '聚丙烯',
      'step-lower',
      [0, y, z],
      zero,
      [0, 0.095 + i * 0.065, i ? -0.095 : 0.095],
      [0.45, 0.023, -0.22 + i * 0.27],
      zero,
      () => {
        const surfaces: Surface[] = [[createBeveledBoard(0.479, 0.015, d, 0.02, 0.002), charcoal]];
        for (let j = -6; j <= 6; j++) {
          const ridge = createBeveledBoard(0.431, 0.0022, 0.005, 0.002, 0.00065).translate(0, 0.0082, j * 0.015);
          surfaces.push([ridge, [0x515250]]);
        }
        for (const dz of [-0.077, 0.077]) {
          surfaces.push([sidewaysBar(0.442, 0.007).translate(0, -0.015, dz), graphite]);
        }
        return surfaces;
      },
    ),
  );
  for (const side of [-1, 1])
    for (const [j, dz] of [-0.077, 0.077].entries()) {
      const slot = rivets[i].length;
      rivets[i].push(
        kit.piece(
          'connector-' + i + '-' + slot,
          'D',
          '踏板定位铆扣',
          'hardware',
          '尼龙压入式连接扣',
          '聚酰胺',
          'shelf-pin',
          [side * 0.221, y - 0.016, z + dz],
          zero,
          [side * 0.12, -0.07, j ? 0.04 : -0.04],
          [-0.58 + slot * 0.048, 0.015, 0.43 + i * 0.045],
          zero,
          () => {
            return [
              [cylinder(0.0035, 0.026), rubber],
              [cylinder(0.007, 0.003).translate(0, -0.013, 0), charcoal],
              [new THREE.ConeGeometry(0.0046, 0.007, 20).translate(0, 0.008, 0), rubber],
            ];
          },
        ),
      );
    }
}
const rail = kit.piece(
  'handrail',
  'E',
  'U 形辅助握把',
  'frame',
  '90 cm 高侧扶手',
  '粉末涂层钢',
  'frame-right',
  [0.221, 0.605, -0.02],
  zero,
  [0.18, 0.13, 0],
  [-0.33, 0.017, 0.19],
  [0, 0, Math.PI / 2],
  () => {
    const pts: Vec3[] = [
      [0, -0.41, 0.156],
      [0, 0.208, 0.156],
      [0, 0.252, 0.153],
      [0, 0.273, 0.142],
      [0, 0.28, 0.119],
      [0, 0.28, -0.104],
      [0, 0.274, -0.131],
      [0, 0.255, -0.144],
      [0, 0.212, -0.146],
      [0, -0.22, -0.146],
    ];
    return [[pathTube(pts, 0.0145), graphite]];
  },
);
for (const [i, [y, z]] of [
  [0.196, 0.136],
  [0.387, -0.166],
].entries()) {
  const bolt = kit.piece(
    'bolt-' + i,
    'F',
    '扶手固定螺栓',
    'hardware',
    '内六角紧固件',
    '镀锌钢',
    'screw',
    [0.235, y, z],
    [0, 0, Math.PI / 2],
    [0.21, -0.032, i ? -0.04 : 0.04],
    [-0.15 + i * 0.057, 0.006, 0.39],
    [Math.PI / 2, 0, 0],
    (id) => socketScrew(id, 0.031),
  );
  bolt.screwAxis = 'x';
  bolts.push(bolt);
}
const sidePose = { pos: [0.2, 0.237, 0] as Vec3, rot: [0, 0, Math.PI / 2] as Vec3 };
const prep = kit.step('侧放阶梯框架', '两片钢管侧架同向摆放，让低阶朝前。', '分开两片侧架，包好涂层外缘。', '前后管脚的开口同向。', frames, false, {
  ...focus(frames[0], 2, '阶梯侧架的第二个折弯朝上', '用平整纸箱保护涂层。'),
  stagePose: sidePose,
});
kit.task(prep, '摆正两片阶梯框架', frames, 'snap');
for (const [i, tread] of steps.entries()) {
  const s = kit.step(
    i ? '装入上阶踏板' : '装入下阶踏板',
    '将踏板两侧的定位点对准侧架，压入四个铆扣。',
    '从管架分离踏板和定位扣。',
    '踏面条纹朝上，四角同时贴合。',
    [tread, ...rivets[i]],
    false,
    { ...focus(rivets[i][0], 4, '铆扣头抵住管架下缘', '踏板贴稳后再压入铆扣。', 'dowel-tap'), stagePose: sidePose },
  );
  kit.task(s, '对齐' + tread.name, [tread], 'snap');
  kit.task(s, '扣合' + tread.name + '的四个定位点', rivets[i], 'click-latch');
}
const f = kit.step('套上橡胶脚套', '沿四个管脚推入脚套，使底面齐平。', '沿管轴取下脚套。', '宽平的橡胶底面朝外。', pads, false, {
  ...focus(pads[0], 4, '脚套完全覆盖管口', '检查每个脚套均无翻边。'),
  stagePose: sidePose,
});
kit.task(
  f,
  '套合前侧脚套',
  pads.filter((_, i) => i % 2 === 0),
  'click-latch',
);
kit.task(
  f,
  '套合后侧脚套',
  pads.filter((_, i) => i % 2 === 1),
  'click-latch',
);
const h = kit.step(
  '扶正凳架，安放侧扶手',
  '将四个脚套落到地面，将 U 形扶手的长短两端分别送到低阶和高阶。',
  '托住扶手并沿插口取下。',
  '示范采用右侧安装，握把沿进深方向延伸。',
  [rail],
  false,
  focus(rail, 1, '两端分别对齐低阶和高阶的连接位', '连接件固定前不要倚靠扶手。', 'shelf-pin', [0.221, 0.386, -0.166]),
);
kit.task(h, '插入 U 形侧扶手', [rail], 'snap');
const b = kit.step('锁紧扶手连接处', '从外侧旋入两颗扶手螺栓，交替拧紧。', '扶稳握把，将上、下连接螺栓退出。', '试推握把，确认接头与侧架均无松动。', bolts, false, {
  ...focus(bolts[0], 2, '螺栓横穿扶手底部', '四脚同时着地并锁紧扶手后方可踏上。', 'cam-bolt'),
  usesAllenKey: true,
});
kit.task(b, '紧固上下两个连接位', bolts, 'screw');
export const basingenStepModel: FurnitureModelDefinition = kit.finish({
  id: 'ikea-30595754',
  series: 'BÄSINGEN',
  cnName: '巴辛根 踏脚凳带扶手，2阶',
  articleNumber: '305.957.54',
  category: 'stool',
  categoryLabel: '双阶踏脚凳',
  dimensions: '48 × 48 × 90 cm',
  subtitle: '炭灰双阶踏面与侧扶手',
  materialSummary: '涂层钢管、聚丙烯和弹性体',
  difficulty: '适中',
  estimatedMinutes: 18,
  tagline: '一高一低两块横纹踏板，旁边的 U 形握把一直延伸到腰侧。',
  swatchHex: '#464746',
  floorRingRadius: 0.43,
  defaultCameraPos: [0.97, 0.89, 1.24],
  defaultCameraTarget: [0, 0.44, 0],
  heroCameraPos: [-0.92, 0.84, 1.13],
  heroCameraTarget: [0, 0.44, 0],
});
basingenStepModel.prepGuide!.unpackCameraPos = [0, 2.25, 0.88];
