import { createPanelGeometry, rectangularOutline, type PanelBore } from './panelGeometry';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { finalizeBuiltPart } from '../three/materials';
import type {
  BuildInteractionKind,
  BuildTask,
  FurnitureModelDefinition,
  PartSpec,
  PrepGuide,
  StepSpec,
  Vec3,
} from '../types/furniture';

const zero: Vec3 = [0, 0, 0];
const q = Math.PI / 2;
const signs = [-1, 1] as const;
type Solid = { geo: () => THREE.BufferGeometry; color: number; pos: Vec3; rot: Vec3 };
function box(w: number, h: number, d: number, color: number, pos: Vec3 = zero, rot: Vec3 = zero): Solid {
  return {
    geo: () => new RoundedBoxGeometry(w, h, d, 2, Math.min(0.0013, w / 5, h / 5, d / 5)),
    color,
    pos,
    rot,
  };
}
function rod(r: number, length: number, color: number, pos: Vec3 = zero, rot: Vec3 = zero): Solid {
  return { geo: () => new THREE.CylinderGeometry(r, r, length, 24), color, pos, rot };
}
const parts: PartSpec[] = [];
const solids = new Map<string, Solid[]>();
const steps: StepSpec[] = [];
const buildTasks: BuildTask[] = [];
const checklist: PrepGuide['checklist'] = [];
let cursorX = -1.2,
  cursorZ = -0.95,
  rowDepth = 0;
function part(
  code: string,
  slug: string,
  name: string,
  category: PartSpec['category'],
  icon: string,
  size: Vec3,
  pos: Vec3,
  explode: Vec3,
  pieces: Solid[],
  material: string,
): PartSpec {
  const id = prefix + '-' + slug;
  // Rotate the shortest dimension onto the vertical axis for the unpack layout.
  const [w, h, d] = size;
  const rot: Vec3 = h <= w && h <= d ? zero : w < d ? [0, 0, q] : [q, 0, 0];
  const flatW = rot[2] ? h : w,
    flatD = rot[0] ? h : d;
  if (cursorX + flatW > 1.2) {
    cursorX = -1.2;
    cursorZ += rowDepth + 0.055;
    rowDepth = 0;
  }
  const unpackPos: Vec3 = [cursorX + flatW / 2, Math.min(...size) / 2 + 0.003, cursorZ + flatD / 2];
  cursorX += flatW + 0.04;
  rowDepth = Math.max(flatD, rowDepth);
  const dimensions = size.map((n) => Math.round(n * 1000)).join(' × ') + ' mm';
  const spec: PartSpec = {
    id,
    name,
    enName: slug,
    partCode: code,
    iconKind: icon,
    category,
    dimensions,
    material,
    tip: '',
    disassembleTip: '',
    stepIndex: -1,
    assembledPos: pos,
    assembledRot: zero,
    explodeOffset: explode,
    approachOffset: explode.map((v) => v * 0.48) as Vec3,
    unpackPos,
    unpackRot: rot,
    trayGroup: category === 'hardware' ? code : undefined,
  };
  parts.push(spec);
  solids.set(id, pieces);
  let item = checklist.find((i) => i.code === code);
  if (!item) {
    item = {
      id: prefix + '-kit-' + code,
      code,
      name,
      spec: dimensions,
      qty: 0,
      iconKind: icon,
      partIds: [],
      isHardware: category === 'hardware',
    };
    checklist.push(item);
  }
  item.qty++;
  item.partIds.push(id);
  return spec;
}
function step(
  title: string,
  instruction: string,
  undo: string,
  kind: BuildInteractionKind,
  members: PartSpec[],
  upright: boolean,
  caution?: StepSpec['caution'],
  detail?: NonNullable<StepSpec['loupe']>['kind'],
) {
  const index = steps.length,
    ids = members.map((p) => p.id),
    first = members[0];
  for (const p of members) {
    p.stepIndex = index;
    p.tip = instruction;
    p.disassembleTip = undo;
  }
  const items = checklist
    .map((i) => ({ ...i, partIds: i.partIds.filter((id) => ids.includes(id)) }))
    .filter((i) => i.partIds.length);
  const hardware = members.filter((p) => p.category === 'hardware');
  const target: Vec3 = upright ? [0, height / 2, 0] : [0, depth / 2, -height / 2];
  steps.push({
    index,
    title,
    description: instruction,
    tip: instruction,
    disassembleTitle: undo,
    disassembleDescription: undo,
    disassembleTip: undo,
    partIds: ids,
    hardwareSummary: hardware.length ? hardware[0].name + ' × ' + hardware.length : '',
    cameraTarget: target,
    cameraPos: [target[0] + 1.05, target[1] + 1.05, target[2] + 1.45],
    stagePose: upright ? { pos: zero, rot: zero } : { pos: [0, depth / 2, 0], rot: [-q, 0, 0] },
    needItems: items.map((i) => ({
      name: i.name,
      code: i.code,
      spec: i.spec,
      iconKind: i.iconKind,
      qty: '× ' + i.partIds.length,
      highlightPartIds: i.partIds,
    })),
    callouts: items.map((i) => ({
      id: i.id,
      text: i.code!,
      sub: i.name,
      pos: members.find((p) => p.id === i.partIds[0])!.assembledPos,
      partIds: i.partIds,
    })),
    hardwareBadge: hardware.length
      ? { iconKind: hardware[0].iconKind!, count: hardware.length, label: hardware[0].name }
      : undefined,
    caution,
    loupe: detail ? { kind: detail, anchorPos: first.assembledPos, caption: instruction } : undefined,
  });
  buildTasks.push({
    id: prefix + '-task-' + index,
    label: title,
    sublabel: instruction,
    partIds: ids,
    primaryPartId: first.id,
    guideStepIndex: index,
    needsAlignment: true,
    interaction: kind,
  });
}

const prefix = 'brimnes',
  height = 0.95,
  depth = 0.41;
const white = 0xf2f0eb,
  band = 0xe8e6de,
  silver = 0xb8bdc0,
  recess = 0x605e59,
  wood = 0xc9a476;
const metalColors = new Set([silver]);
const board = '白色覆膜板材',
  metal = '镀镍钢';
const shelfY = [0.357, 0.648],
  hingeY = [0.193, 0.846];
const sides = signs.map((s) => {
  const bores: PanelBore[] = [];
  for (const y of shelfY)
    for (const offset of [-0.032, 0, 0.032])
      for (const z of [-0.126, 0.119]) {
        bores.push({
          axis: 'x',
          side: s === 1 ? -1 : 1,
          mouth: [-s * 0.009, y + offset - 0.466 - 0.011, z],
          profile: [
            [0, 0.0026],
            [0.009, 0.0026],
          ],
        });
      }
  for (const z of [-0.125, 0.125]) {
    bores.push({
      axis: 'x',
      side: s === 1 ? -1 : 1,
      mouth: [-s * 0.009, 0.912 - 0.466, z],
      profile: [
        [0, 0.0076],
        [0.012, 0.0076],
      ],
    });
  }
  const profile: [number, number][] = [
    [-0.009, -0.195],
    [0.009, -0.195],
    [0.009, -0.186],
    [0.003, -0.186],
    [0.003, -0.181],
    [0.009, -0.181],
    [0.009, 0.195],
    [-0.009, 0.195],
  ];
  if (s === 1) {
    for (const v of profile) v[0] *= -1;
    profile.reverse();
  }
  return part(
    'A',
    'side-' + s,
    '带背槽侧板',
    'panel',
    'panel-tall',
    [0.018, 0.932, 0.39],
    [s * 0.381, 0.466, -0.008],
    [s * 0.34, 0, 0],
    [{ geo: () => createPanelGeometry(profile, 0.932, bores), color: white, pos: zero, rot: zero }],
    board,
  );
});
function rail(code: string, id: string, name: string, w: number, y: number, direction: number) {
  // The inner skin stops on either side of the continuous 5 mm back groove.
  return part(
    code,
    id,
    name,
    'panel',
    'panel-wide',
    [w, 0.018, 0.39],
    [0, y, -0.008],
    [0, direction * -0.25, 0],
    [
      box(w, 0.012, 0.39, white, [0, -direction * 0.003, 0]),
      box(w, 0.006, 0.376, white, [0, direction * 0.006, 0.007]),
      box(w, 0.006, 0.009, white, [0, direction * 0.006, -0.1905]),
    ],
    board,
  );
}
const bottom = rail('B', 'bottom', '带槽底板', 0.744, 0.074, 1);
const top = rail('C', 'top', '带槽盖板', 0.78, 0.941, -1);
const kick = part(
  'D',
  'plinth',
  '内缩踢脚板',
  'panel',
  'plinth',
  [0.744, 0.065, 0.016],
  [0, 0.0325, 0.141],
  [0, -0.11, 0.15],
  [box(0.744, 0.065, 0.016, white)],
  board,
);
const back = part(
  'E',
  'back',
  '中央折叠纤维背板',
  'panel',
  'back-panel',
  [0.754, 0.859, 0.004],
  [0, 0.5075, -0.1915],
  [0, 0.02, -0.29],
  [
    ...signs.map((s) => box(0.3768, 0.859, 0.0036, band, [s * 0.1886, 0, 0])),
    box(0.026, 0.856, 0.0004, 0xd3cbbd, [0, 0, -0.002]),
  ],
  '胶带铰接纤维板材',
);
const jointLevels = [0.074, 0.923];
const dowels = signs.flatMap((s) =>
  jointLevels.map((y, i) =>
    part(
      'J',
      'dowel-' + s + '-' + i,
      '定位木销',
      'hardware',
      'dowel',
      [0.03, 0.008, 0.008],
      [s * 0.372, y, 0.015],
      [s * 0.14, i ? 0.14 : -0.1, 0],
      [
        rod(0.004, 0.03, wood, zero, [0, 0, q]),
        ...[-0.01, 0, 0.01].map((x) => rod(0.0041, 0.0008, 0xb99668, [x, 0, 0], [0, 0, q])),
      ],
      '榉木',
    ),
  ),
);
const bolts = signs.flatMap((s) =>
  jointLevels.flatMap((y, i) =>
    signs.map((f) =>
      part(
        'K',
        'bolt-' + s + '-' + i + '-' + f,
        '偏心螺杆',
        'hardware',
        'cam-bolt',
        [0.032, 0.008, 0.008],
        [s * 0.36, y, f * 0.125],
        [s * 0.19, i ? 0.12 : -0.13, f * 0.09],
        [
          rod(0.003, 0.031, silver, zero, [0, 0, q]),
          rod(0.0043, 0.004, silver, [-s * 0.013, 0, 0], [0, 0, q]),
          ...[-0.003, 0, 0.003, 0.006].map((x) => rod(0.0035, 0.0013, silver, [s * x, 0, 0], [0, 0, q])),
        ],
        metal,
      ),
    ),
  ),
);
// Upper fasteners descend from the overhanging cap into the side-board end grain.
for (const p of [...dowels, ...bolts].filter((p) => p.assembledPos[1] > 0.8)) {
  const s = Math.sign(p.assembledPos[0]);
  p.assembledPos = [s * 0.381, p.iconKind === 'dowel' ? 0.932 : 0.925, p.assembledPos[2]];
  for (const piece of solids.get(p.id)!) {
    piece.pos = [0, s * piece.pos[0], 0];
    piece.rot = zero;
  }
  p.unpackRot = [0, 0, q];
}
const cams = bolts.map((p, i) =>
  part(
    'L',
    'cam-' + i,
    '十字槽偏心轮',
    'hardware',
    'cam-lock',
    [0.015, 0.012, 0.015],
    [
      Math.sign(p.assembledPos[0]) * 0.348,
      p.assembledPos[1] + (p.assembledPos[1] < 0.1 ? 0.004 : -0.004),
      p.assembledPos[2],
    ],
    [p.explodeOffset[0], p.assembledPos[1] < 0.1 ? 0.14 : -0.14, p.explodeOffset[2]],
    [
      rod(0.0075, 0.012, silver),
      ...signs.flatMap((s) => [
        box(0.01, 0.0004, 0.0016, recess, [0, s * 0.006, 0]),
        box(0.0016, 0.0004, 0.008, recess, [0, s * 0.006, 0]),
      ]),
    ],
    metal,
  ),
);
for (const cam of cams.filter((p) => p.assembledPos[1] > 0.8)) {
  const s = Math.sign(cam.assembledPos[0]);
  cam.assembledPos = [s * 0.378, 0.912, cam.assembledPos[2]];
  cam.assembledRot = [0, 0, s * q];
}
const pins = signs.flatMap((s) =>
  shelfY.flatMap((y, i) =>
    signs.map((f) =>
      part(
        'M',
        'pin-' + s + '-' + i + '-' + f,
        '层板托钉',
        'hardware',
        'shelf-pin',
        [0.018, 0.006, 0.006],
        [s * 0.372, y - 0.011, f < 0 ? -0.134 : 0.111],
        [s * 0.13, 0.08, f * 0.12],
        [
          rod(0.0025, 0.018, silver, zero, [0, 0, q]),
          rod(0.0035, 0.002, silver, [-s * 0.002, 0, 0], [0, 0, q]),
        ],
        metal,
      ),
    ),
  ),
);
const shelves = shelfY.map((y, i) =>
  part(
    'F',
    'shelf-' + i,
    '活动层板',
    'panel',
    'panel-wide',
    [0.742, 0.016, 0.354],
    [0, y, -0.004],
    [0, 0.12 + i * 0.08, 0.24 + i * 0.13],
    [box(0.742, 0.016, 0.354, white)],
    board,
  ),
);
const doors = signs.map((s) => {
  const bores: PanelBore[] = hingeY.map((y) => ({
    axis: 'z',
    side: -1,
    mouth: [s * 0.168, y - 0.51, -0.008],
    profile: [
      [0, 0.0175],
      [0.011, 0.0175],
    ],
  }));
  return part(
    'G',
    'door-' + s,
    '铣杯孔平开门',
    'panel',
    'door',
    [0.385, 0.838, 0.016],
    [s * 0.194, 0.51, 0.197],
    [s * 0.19, 0.025, 0.37],
    [
      {
        geo: () => createPanelGeometry(rectangularOutline(0.385, 0.016), 0.838, bores),
        color: white,
        pos: zero,
        rot: zero,
      },
    ],
    board,
  );
});
const hinges = signs.flatMap((s) =>
  hingeY.map((y, i) =>
    part(
      'N',
      'hinge-' + s + '-' + i,
      '杯状铰链',
      'hardware',
      'hinge',
      [0.043, 0.055, 0.046],
      [s * 0.362, y, 0.189],
      [s * 0.12, 0.06, 0.23],
      [
        {
          geo: () =>
            new THREE.LatheGeometry(
              [
                [0.0175, 0],
                [0.017, 0.008],
                [0.015, 0.01],
                [0, 0.01],
                [0, 0.0087],
                [0.014, 0.0087],
                [0.0155, 0.007],
                [0.0162, 0],
                [0.0175, 0],
              ].map(([r, h]) => new THREE.Vector2(r, h)),
              32,
            ),
          color: silver,
          pos: zero,
          rot: [q, 0, 0],
        },
        ...signs.map((f) => box(0.028, 0.012, 0.002, silver, [0, f * 0.021, 0])),
        box(0.012, 0.014, 0.034, silver, [s * 0.003, 0, -0.016]),
        box(0.003, 0.035, 0.025, silver, [s * 0.009, 0, -0.031]),
        ...signs.map((f) => rod(0.0035, 0.002, recess, [0, f * 0.022, -0.001], [q, 0, 0])),
      ],
      metal,
    ),
  ),
);
const pulls = signs.map((s) =>
  part(
    'H',
    'pull-' + s,
    '长条金属拉手',
    'hardware',
    'handle',
    [0.013, 0.158, 0.025],
    [s * 0.039, 0.768, 0.216],
    [s * 0.06, 0.02, 0.44],
    [
      box(0.012, 0.158, 0.009, silver, [0, 0, 0.009]),
      ...signs.map((f) => box(0.01, 0.012, 0.02, silver, [0, f * 0.071, -0.002])),
    ],
    metal,
  ),
);
function driverScrew(
  pos: Vec3,
  id: string,
  code: string,
  name: string,
  axis: 'x' | 'z',
  direction: number,
  length: number,
) {
  const rot: Vec3 = axis === 'x' ? [0, 0, -direction * q] : [direction * q, 0, 0];
  const along = (offset: number): Vec3 =>
    axis === 'x' ? [offset * direction, 0, 0] : [0, 0, offset * direction];
  const size: Vec3 = axis === 'x' ? [length, 0.007, 0.007] : [0.007, 0.007, length];
  const p = part(
    code,
    id,
    name,
    'hardware',
    'screw',
    size,
    pos,
    [pos[0] > 0.1 ? 0.13 : -0.13, 0.06, 0.24],
    [
      rod(0.002, length, silver, zero, rot),
      rod(0.0037, 0.0018, silver, along(-length / 2), rot),
      box(0.0047, 0.0004, 0.001, recess, along(-length / 2 - 0.0009), rot),
      box(0.001, 0.0004, 0.0047, recess, along(-length / 2 - 0.0009), rot),
    ],
    metal,
  );
  p.screwAxis = axis;
  return p;
}
const mountScrews = hinges.flatMap((h, i) =>
  signs.map((f) => {
    const [x, y, z] = h.assembledPos,
      side = Math.sign(x);
    return driverScrew(
      [side * 0.378, y + f * 0.011, z - 0.031],
      'mount-screw-' + i + '-' + f,
      'R',
      '铰链座固定螺丝',
      'x',
      side,
      0.015,
    );
  }),
);
const cupScrews = hinges.flatMap((h, i) =>
  signs.map((f) => {
    const [x, y, z] = h.assembledPos;
    return driverScrew(
      [x, y + f * 0.022, z + 0.005],
      'cup-screw-' + i + '-' + f,
      'S',
      '门侧杯座螺丝',
      'z',
      1,
      0.012,
    );
  }),
);
const pullScrews = pulls.flatMap((p, i) =>
  signs.map((f) =>
    driverScrew(
      [p.assembledPos[0], p.assembledPos[1] + f * 0.071, 0.199],
      'handle-screw-' + i + '-' + f,
      'T',
      '拉手固定螺钉',
      'z',
      1,
      0.021,
    ),
  ),
);
const angles = signs.map((s) =>
  part(
    'P',
    'anchor-' + s,
    '防倾倒角码',
    'hardware',
    'wall-bracket',
    [0.031, 0.033, 0.035],
    [s * 0.31, 0.917, -0.184],
    [s * 0.09, 0.18, -0.22],
    [
      box(0.031, 0.002, 0.035, silver, [0, 0.014, 0]),
      box(0.031, 0.033, 0.002, silver, [0, 0, -0.016]),
      rod(0.005, 0.001, recess, [0, -0.005, -0.0148], [q, 0, 0]),
    ],
    metal,
  ),
);
const screws = angles.map((p, i) =>
  part(
    'Q',
    'anchor-screw-' + i,
    '角码柜端螺丝',
    'hardware',
    'screw',
    [0.009, 0.017, 0.009],
    [p.assembledPos[0], 0.936, -0.18],
    [0, 0.17, -0.14],
    [
      rod(0.0025, 0.016, silver),
      rod(0.0045, 0.002, silver, [0, -0.007, 0]),
      box(0.006, 0.0006, 0.001, recess, [0, -0.0082, 0]),
    ],
    metal,
  ),
);
for (const p of bolts) p.screwAxis = p.assembledPos[1] > 0.8 ? 'y' : 'x';
for (const p of cams) p.screwAxis = p.assembledPos[1] > 0.8 ? 'x' : 'y';
for (const p of screws) p.screwAxis = 'y';
step('铺开带槽侧板', '在软垫上对齐侧板，找出后缘的连续背槽。', '分开并平放两块侧板。', 'snap', sides, false, {
  icon: 'protect',
  text: '让长边靠软垫，防止板角磕碰。',
});
step(
  '轻敲定位木销',
  '将四根木销敲入端部定位孔，保留外露段。',
  '沿孔轴抽出木销。',
  'tap-hammer',
  dowels,
  false,
  undefined,
  'dowel-tap',
);
step(
  '拧入偏心螺杆',
  '把螺杆拧到台肩贴合，杆头留给偏心轮。',
  '逐枚旋出偏心螺杆。',
  'screw',
  bolts,
  false,
  undefined,
  'cam-bolt',
);
step(
  '接合底板与踢脚板',
  '对正两侧底孔，合上底板并将踢脚板装在前沿内侧。',
  '松开侧板后取出底板与踢脚板。',
  'snap',
  [bottom, kick],
  false,
);
step(
  '展开并滑入背板',
  '展开两扇纤维板，沿左右槽推到底板槽底。',
  '从上端平稳抽出背板，沿中央胶带折合。',
  'slide-track',
  [back],
  false,
);
step('盖上顶板', '顶板后槽套住背板，沿木销将两端压平。', '托住顶板两端并松开顶槽。', 'snap', [top], false);
step(
  '转紧偏心轮',
  '箭头朝螺杆头，用起子旋至接缝贴紧。',
  '逆向回转偏心轮并取出。',
  'cam-lock',
  cams,
  false,
  { icon: 'align', text: '若偏心轮立即遇阻，先重新对齐螺杆头。' },
  'cam-lock',
);
step(
  '扶正柜体并放置角码',
  '两人扶正柜体，将角码贴在顶部后方。',
  '扶稳柜体，解除墙端固定并取下角码。',
  'snap',
  angles,
  true,
  { icon: 'two-people', text: '翻转前清空柜内，由两人各扶一侧。' },
  'wall-bracket',
);
step(
  '固定防倾倒角码',
  '旋紧柜端螺丝，再用适配墙体的紧固件固定墙端。',
  '扶稳柜体后松开角码螺丝。',
  'screw',
  screws,
  true,
  { icon: 'wall', text: '墙端紧固件须按实际墙体选择，固定后再加载。' },
  'wall-bracket',
);
step(
  '卡入两层托钉',
  '每层四枚托钉插在同一排，肩部贴合内壁。',
  '取下层板后拔出托钉。',
  'click-latch',
  pins,
  true,
  undefined,
  'shelf-pin',
);
step(
  '装入两块活动层板',
  '依次倾斜送入层板，让底面落在四点支撑上。',
  '抬起前缘，斜向抽出层板。',
  'snap',
  shelves,
  true,
);
step(
  '装好四只杯状铰链',
  '把铰链座固定在侧壁，对正门背的杯孔位置。',
  '托住柜门，依次松开铰链。',
  'snap',
  hinges,
  true,
);
step(
  '紧固侧壁铰链座',
  '从柜内拧入每座两枚螺丝，让铰链座平贴侧板。',
  '扶住铰链座并旋出螺丝。',
  'screw',
  mountScrews,
  true,
);
step(
  '挂上双开柜门',
  '托住门底，令上下两个杯孔与铰链吻合，再紧固门侧。',
  '托住门板并释放上下铰链。',
  'click-latch',
  doors,
  true,
  { icon: 'align', text: '检查两门之间的缝隙，上下应一致。' },
);
step(
  '锁紧门背杯座',
  '扶住门板，依次拧紧四只杯座两端的螺丝。',
  '托住门板，逐一卸下杯座螺丝。',
  'screw',
  cupScrews,
  true,
);
step(
  '对齐两只金属拉手',
  '竖直贴合拉手，从门背紧固，再检查开合。',
  '扶住拉手并松开门背紧固件。',
  'snap',
  pulls,
  true,
);
step(
  '拧入拉手固定螺钉',
  '从门背穿入四枚螺钉，轮流紧固上下两端。',
  '托住拉手，从门背旋出固定螺钉。',
  'screw',
  pullScrews,
  true,
);
// Rotate the right leaf about the tape seam when the unpack tray lays the back flat.
class FoldingBack extends THREE.Group {
  readonly leaf = new THREE.Group();
  constructor() {
    super();
    this.add(this.leaf);
  }
  private poseLeaf() {
    const folded = Math.abs(this.rotation.x - q) < 0.001;
    this.leaf.rotation.y = folded ? Math.PI : 0;
    this.leaf.position.z = folded ? -0.004 : 0;
  }
  override updateMatrixWorld(force?: boolean) {
    this.poseLeaf();
    super.updateMatrixWorld(force);
  }
  override updateWorldMatrix(parents: boolean, children: boolean) {
    this.poseLeaf();
    super.updateWorldMatrix(parents, children);
  }
}

export const brimnesModel: FurnitureModelDefinition = {
  meta: {
    id: prefix,
    series: 'BRIMNES',
    cnName: '百灵 双门储物柜',
    articleNumber: '003.518.61',
    category: 'storage',
    categoryLabel: '储物',
    dimensions: '78 × 41 × 95 cm',
    subtitle: '白色双门活动层板柜',
    materialSummary: '白色饰面板、纤维背板、镀镍铰链与条形拉手',
    difficulty: '适中',
    estimatedMinutes: 45,
    partCount: parts.filter((p) => p.category !== 'hardware').length,
    hardwareCount: parts.filter((p) => p.category === 'hardware').length,
    tagline: '齐平的白色门板配两支细长拉手，内缩踢脚板托住双层收纳空间。',
    swatchHex: '#f2f0eb',
    floorRingRadius: 0.65,
    defaultCameraPos: [1.27, 1.02, 1.8],
    defaultCameraTarget: [0, 0.475, 0],
    heroCameraPos: [1.12, 0.92, 1.58],
    heroCameraTarget: [0, 0.475, 0],
  },
  parts,
  steps,
  buildTasks,
  prepGuide: {
    floorSpace: '预留约 2.6 × 3.8 m 平整地面，铺开包装纸板。',
    people: '建议两人扶正柜体。',
    tools: [
      {
        id: 'driver',
        name: '十字螺丝刀',
        iconKind: 'screwdriver',
        required: true,
        workaround: '可用配十字批头的手动棘轮起子。',
      },
      {
        id: 'mallet',
        name: '橡胶锤',
        iconKind: 'hammer',
        required: false,
        workaround: '可隔木块轻敲，保护表面。',
      },
    ],
    checklist,
    unpackCameraPos: [0, 5.4, 2.25],
    unpackCameraTarget: [0, 0, (cursorZ + rowDepth - 0.95) / 2],
    unpackCallouts: checklist
      .filter((i) => !i.isHardware)
      .map((i) => ({
        id: i.id,
        text: i.code!,
        sub: i.name,
        pos: parts.find((p) => p.id === i.partIds[0])!.unpackPos!,
        partIds: i.partIds,
      })),
  },
  buildParts() {
    return new Map(
      parts.map((p) => {
        const group = p === back ? new FoldingBack() : new THREE.Group(),
          meshes: THREE.Mesh[] = [],
          edges: THREE.LineSegments[] = [];
        for (const solid of solids.get(p.id)!) {
          const geo = solid.geo(),
            metal = metalColors.has(solid.color);
          const mesh = new THREE.Mesh(
            geo,
            new THREE.MeshStandardMaterial({
              color: solid.color,
              roughness: metal ? 0.34 : 0.58,
              metalness: metal ? 0.67 : 0.12,
            }),
          );
          mesh.position.set(...solid.pos);
          mesh.rotation.set(...solid.rot);
          mesh.castShadow = mesh.receiveShadow = true;
          const parent = group instanceof FoldingBack && solid.pos[0] > 0 ? group.leaf : group;
          parent.add(mesh);
          meshes.push(mesh);
          const line = new THREE.LineSegments(
            new THREE.EdgesGeometry(geo, 45),
            new THREE.LineBasicMaterial({ color: 0x686b6b, transparent: true, opacity: 0.24 }),
          );
          line.position.copy(mesh.position);
          line.rotation.copy(mesh.rotation);
          parent.add(line);
          edges.push(line);
        }
        return [
          p.id,
          finalizeBuiltPart(
            p.id,
            { group, meshes, edges },
            p.material.includes('板材'),
            p.iconKind === 'dowel',
          ),
        ];
      }),
    );
  },
};
