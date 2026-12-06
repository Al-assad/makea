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
    usesAllenKey: kind === 'screw',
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

/** A round button head with a recessed six-sided drive, modelled around the X axis. */
function boltHead(side: number): THREE.BufferGeometry {
  const vertices: number[] = [],
    indices: number[] = [];
  const sections = 24;
  const rings = [
    { x: -0.0016, r: 0.0048 },
    { x: -0.0006, r: 0.0061 },
    { x: 0.0008, r: 0.0062 },
    { x: 0.0026, r: 0.0052 },
    { x: 0.0034, r: 0.0039 },
    { x: 0.0034, r: 0.0022, hex: true },
    { x: 0.0013, r: 0.0022, hex: true },
  ];
  for (const ring of rings)
    for (let j = 0; j < sections; j++) {
      const a = (j * 2 * Math.PI) / sections;
      const r = ring.hex
        ? (ring.r * Math.cos(Math.PI / 6)) / Math.cos((a % (Math.PI / 3)) - Math.PI / 6)
        : ring.r;
      vertices.push(side * ring.x, r * Math.cos(a), side * r * Math.sin(a));
    }
  for (let i = 0; i < rings.length - 1; i++)
    for (let j = 0; j < sections; j++) {
      const a = i * sections + j,
        b = i * sections + ((j + 1) % sections);
      indices.push(a, b, a + sections, b, b + sections, a + sections);
    }
  const last = (rings.length - 1) * sections;
  for (let j = 1; j < sections - 1; j++) indices.push(last, last + j, last + j + 1);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}
function fastener(
  code: string,
  id: string,
  name: string,
  s: number,
  pos: Vec3,
  finish: number,
  offset: Vec3,
) {
  const p = part(
    code,
    id,
    name,
    'hardware',
    'screw',
    [0.026, 0.0124, 0.0124],
    pos,
    offset,
    [
      { geo: () => boltHead(s), color: finish, pos: zero, rot: zero },
      rod(0.0025, 0.021, finish, [-s * 0.011, 0, 0], [0, 0, q]),
      ...[0.01, 0.012, 0.014, 0.016, 0.018, 0.02].map((x) =>
        rod(0.003, 0.001, finish, [-s * x, 0, 0], [0, 0, q]),
      ),
    ],
    '内六角钢螺栓',
  );
  p.screwAxis = 'x';
  return p;
}

function rectangle(w: number, h: number, r = 0.002) {
  const shape = new THREE.Shape(),
    x = w / 2,
    y = h / 2;
  r = Math.min(r, x, y);
  shape.moveTo(-x + r, -y);
  shape.lineTo(x - r, -y);
  shape.quadraticCurveTo(x, -y, x, -y + r);
  shape.lineTo(x, y - r);
  shape.quadraticCurveTo(x, y, x - r, y);
  shape.lineTo(-x + r, y);
  shape.quadraticCurveTo(-x, y, -x, y - r);
  shape.lineTo(-x, -y + r);
  shape.quadraticCurveTo(-x, -y, -x + r, -y);
  shape.closePath();
  return shape;
}
function circle(x: number, y: number, r: number) {
  const path = new THREE.Path();
  path.absarc(x, y, r, 0, 2 * Math.PI, true);
  return path;
}
function plate(shape: THREE.Shape, t: number, color: number, pos: Vec3 = zero, rot: Vec3 = zero): Solid {
  return {
    geo: () =>
      new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false, curveSegments: 10 }).translate(
        0,
        0,
        -t / 2,
      ),
    color,
    pos,
    rot,
  };
}
function bracket(id: string, code: string, pos: Vec3) {
  const flange = rectangle(0.029, 0.036);
  flange.holes.push(circle(0, 0, 0.0037));
  return part(
    code,
    id,
    '防倾倒上墙角码',
    'hardware',
    'wall-bracket',
    [0.029, 0.036, 0.038],
    pos,
    [Math.sign(pos[0]) * 0.09, 0.16, -0.19],
    [plate(flange, 0.002, steel, [0, 0, -0.018]), plate(flange, 0.002, steel, [0, 0.017, 0], [q, 0, 0])],
    '镀锌钢',
  );
}

const prefix = 'ikea-90251452',
  height = 0.63,
  depth = 0.4;
const shell = 0xe7e8e4,
  face = 0xf1f1ec,
  hem = 0xd5d7d2,
  steel = 0xa9aeb0,
  pinMetal = 0x737c80,
  dark = 0x383d40;
const metalColors = new Set([steel, pinMetal]),
  coating = '白色粉末涂层钢板';
function folded(
  code: string,
  id: string,
  name: string,
  w: number,
  d: number,
  y: number,
  lip: number,
  offset: Vec3,
  cables = false,
  x = 0,
) {
  const outline = rectangle(w, d, 0.003);
  if (cables) for (const s of signs) outline.holes.push(circle(s * 0.292, 0.128, 0.027));
  const panel = part(
    code,
    id,
    name,
    'panel',
    'panel-wide',
    [w, 0.017, d],
    [x, y, 0],
    offset,
    [
      plate(outline, 0.0018, face, zero, [-q, 0, 0]),
      ...signs.flatMap((s) => [
        box(w - 0.003, 0.016, 0.0018, shell, [0, lip * 0.008, s * (d / 2 - 0.001)]),
        box(w - 0.006, 0.0018, 0.006, hem, [0, lip * 0.015, s * (d / 2 - 0.003)]),
        box(0.0018, 0.016, d - 0.003, hem, [s * (w / 2 - 0.001), lip * 0.008, 0]),
      ]),
    ],
    coating,
  );
  panel.unpackPos![1] = lip < 0 ? 0.02 : 0.004;
  return panel;
}
const base = folded('A', 'floor', '双理线孔底板', 1.181, 0.391, 0.172, 1, [0, -0.22, 0], true);
const grommets = signs.map((s) => {
  const ring = new THREE.Shape();
  ring.absarc(0, 0, 0.03, 0, Math.PI * 2);
  ring.holes.push(circle(0, 0, 0.024));
  return part(
    'B',
    'grommet-' + s,
    '理线孔护圈',
    'hardware',
    'washer',
    [0.06, 0.004, 0.06],
    [s * 0.292, 0.173, -0.128],
    [s * 0.11, 0.08, -0.13],
    [plate(ring, 0.0035, dark, zero, [-q, 0, 0])],
    '软质塑料',
  );
});
const walls = signs.map((s) =>
  part(
    'C',
    'wall-' + s,
    '卷边侧板',
    'panel',
    'panel-tall',
    [0.016, 0.448, 0.391],
    [s * 0.59, 0.397, 0],
    [s * 0.27, 0, 0],
    [
      box(0.002, 0.448, 0.391, shell),
      ...signs.map((f) => box(0.016, 0.448, 0.002, hem, [-s * 0.007, 0, f * 0.1945])),
      ...[-0.065, 0, 0.065].flatMap((y) =>
        signs.map((f) => box(0.004, 0.009, 0.014, hem, [-s * 0.0025, y, f * 0.12])),
      ),
    ],
    coating,
  ),
);
const back = part(
  'D',
  'back',
  '压筋钢背板',
  'panel',
  'back-panel',
  [1.177, 0.444, 0.008],
  [0, 0.398, -0.194],
  [0, 0, -0.27],
  [
    box(1.177, 0.444, 0.0015, shell),
    ...[-0.42, -0.14, 0.14, 0.42].map((x) => box(0.01, 0.417, 0.005, hem, [x, 0, 0.002])),
  ],
  coating,
);
const divider = part(
  'E',
  'divider',
  '中间立隔板',
  'panel',
  'panel-tall',
  [0.012, 0.45, 0.365],
  [0, 0.398, 0],
  [0, 0.11, 0.21],
  [
    box(0.002, 0.45, 0.365, shell),
    ...signs.map((f) => box(0.012, 0.45, 0.002, hem, [0, 0, f * 0.1815])),
    ...signs.flatMap((s) => signs.map((f) => box(0.004, 0.009, 0.014, hem, [s * 0.0025, 0, f * 0.12]))),
  ],
  coating,
);
const top = folded('F', 'top', '折边柜顶', 1.19, 0.4, 0.629, -1, [0, 0.23, 0]);
const legs = signs.flatMap((s) =>
  signs.map((f) =>
    part(
      'G',
      'leg-' + s + '-' + f,
      '外露方管高脚',
      'leg',
      'leg',
      [0.038, 0.173, 0.038],
      [s * 0.562, 0.0865, f * 0.166],
      [s * 0.16, -0.18, f * 0.15],
      [
        ...signs.flatMap((k) => [
          box(0.0015, 0.165, 0.022, shell, [k * 0.01025, 0, 0]),
          box(0.019, 0.165, 0.0015, shell, [0, 0, k * 0.01025]),
        ]),
        box(0.022, 0.005, 0.022, dark, [0, -0.084, 0]),
        box(0.038, 0.004, 0.038, hem, [0, 0.0845, 0]),
      ],
      '烤漆方钢管',
    ),
  ),
);
const legBolts = legs.map((p, i) => {
  const b = fastener(
    'H',
    'leg-bolt-' + i,
    '支腿固定螺栓',
    1,
    [p.assembledPos[0], 0.175, p.assembledPos[2]],
    steel,
    [p.explodeOffset[0], 0.14, p.explodeOffset[2]],
  );
  b.assembledRot = [0, 0, q];
  b.screwAxis = 'y';
  return b;
});
const hooks = signs.flatMap((bay) =>
  signs.flatMap((s) =>
    signs.map((f) => {
      const x = bay * 0.294 + s * 0.289;
      return part(
        'I',
        'hook-' + bay + '-' + s + '-' + f,
        '层板折钢托钩',
        'hardware',
        'shelf-pin',
        [0.012, 0.013, 0.014],
        [x, 0.382, f * 0.12],
        [s * 0.11, 0.08, f * 0.1],
        [box(0.002, 0.013, 0.014, steel), box(0.012, 0.002, 0.014, steel, [-s * 0.005, 0, 0])],
        '镀锌钢',
      );
    }),
  ),
);
const shelves = signs.map((s) =>
  folded('J', 'shelf-' + s, '活动金属层板', 0.582, 0.35, 0.398, -1, [s * 0.1, 0.1, 0.25], false, s * 0.295),
);
const hinges = signs.flatMap((s) =>
  signs.map((f) =>
    part(
      'K',
      'pivot-' + s + '-' + f,
      '门轴插销',
      'hardware',
      'shelf-pin',
      [0.015, 0.022, 0.012],
      [s * 0.569, 0.398 + f * 0.213, 0.181],
      [s * 0.16, f * 0.11, 0.14],
      [
        rod(0.0036, 0.021, steel),
        rod(0.006, 0.004, pinMetal),
        box(0.01, 0.003, 0.004, pinMetal, [-s * 0.004, 0, 0]),
      ],
      '镀锌钢',
    ),
  ),
);
const doorWidth = 0.578,
  lockY = 0.027;
const doors = signs.map((s) => {
  const shape = rectangle(doorWidth, 0.432, 0.003);
  shape.holes.push(circle(-s * 0.228, lockY, 0.008));
  const blades: Solid[] = [];
  for (const y of [0.117, 0.14, 0.163])
    for (const x of [-0.176, 0, 0.176]) {
      const slot = rectangle(0.133, 0.01, 0.0042);
      const path = new THREE.Path(slot.getPoints(8).map((p) => p.add(new THREE.Vector2(x, y))));
      shape.holes.push(path);
      // A pressed hood projects toward the viewer and leaves the lower edge open.
      const section = new THREE.Shape();
      section.moveTo(0, 0);
      section.quadraticCurveTo(0.001, 0.006, 0.008, 0.009);
      section.lineTo(0.009, 0.007);
      section.quadraticCurveTo(0.003, 0.005, 0.001, -0.0005);
      section.closePath();
      blades.push({
        geo: () =>
          new THREE.ExtrudeGeometry(section, { depth: 0.131, bevelEnabled: false, curveSegments: 8 })
            .translate(0, 0, -0.0655)
            .rotateZ(-q)
            .rotateY(-q),
        color: face,
        pos: [x, y + 0.005, 0],
        rot: zero,
      });
    }
  return part(
    'L',
    'door-' + s,
    '顶部百叶柜门',
    'panel',
    'panel-tall',
    [doorWidth, 0.432, 0.015],
    [s * 0.29, 0.398, 0.191],
    [s * 0.15, 0.01, 0.32],
    [
      plate(shape, 0.0016, face),
      ...blades,
      ...signs.flatMap((k) => [
        box(0.0016, 0.43, 0.013, hem, [k * (doorWidth / 2 - 0.001), 0, -0.006]),
        box(doorWidth - 0.003, 0.0016, 0.013, hem, [0, k * 0.215, -0.006]),
      ]),
      ...signs.map((f) => rod(0.006, 0.016, hem, [s * 0.279, f * 0.201, -0.01])),
    ],
    coating,
  );
});
const locks = signs.map((s) =>
  part(
    'M',
    'lock-' + s,
    '四分之一转钥匙锁',
    'hardware',
    'cam-lock',
    [0.022, 0.026, 0.032],
    [s * (0.29 - 0.228), 0.398 + lockY, 0.191],
    [s * 0.06, 0, 0.41],
    [
      rod(0.0077, 0.022, steel, [0, 0, -0.006], [q, 0, 0]),
      rod(0.011, 0.0035, steel, [0, 0, 0.002], [q, 0, 0]),
      rod(0.0077, 0.001, pinMetal, [0, 0, 0.004], [q, 0, 0]),
      box(0.002, 0.009, 0.001, dark, [0, 0, 0.0048]),
      box(0.025, 0.007, 0.003, steel, [-s * 0.009, 0, -0.017]),
    ],
    '镀镍锁芯与钢拨片',
  ),
);
// Mirrored returns and lock tongues face upward on the unpack mat.
for (const p of [...walls, ...hooks, ...locks]) {
  if (p.explodeOffset[0] > 0) p.unpackRot = [0, 0, -q];
}
const keys = signs.map((s) => {
  const blank = new THREE.Shape();
  blank.moveTo(-0.008, 0.002);
  blank.lineTo(0.008, 0.002);
  blank.quadraticCurveTo(0.014, 0.011, 0.021, 0.006);
  blank.quadraticCurveTo(0.029, -0.001, 0.021, -0.007);
  blank.quadraticCurveTo(0.014, -0.012, 0.008, -0.002);
  blank.lineTo(0.002, -0.002);
  blank.lineTo(0, -0.004);
  blank.lineTo(-0.003, -0.002);
  blank.lineTo(-0.005, -0.003);
  blank.lineTo(-0.008, -0.001);
  blank.closePath();
  blank.holes.push(circle(0.018, 0, 0.0037));
  return part(
    'P',
    'key-' + s,
    '柜门钥匙与钥匙圈',
    'hardware',
    'screw',
    [0.02, 0.032, 0.035],
    [s * 0.062, 0.398 + lockY, 0.196],
    [s * 0.09, 0, 0.49],
    [
      plate(blank, 0.0015, steel, zero, [0, -q, 0]),
      {
        geo: () => new THREE.TorusGeometry(0.01, 0.00075, 8, 28),
        color: steel,
        pos: [0, -0.01, 0.018],
        rot: [0, 0.35, 0],
      },
    ],
    '镀镍钢',
  );
});
const anchors = signs.map((s) => bracket('anchor-' + s, 'N', [s * 0.45, 0.61, -0.181]));
const anchorBolts = anchors.map((p, i) => {
  const b = fastener('O', 'anchor-bolt-' + i, '角码固定螺栓', 1, [p.assembledPos[0], 0.63, -0.181], steel, [
    p.explodeOffset[0],
    0.2,
    -0.13,
  ]);
  b.assembledRot = [0, 0, q];
  b.screwAxis = 'y';
  return b;
});
step(
  '放好理线底板',
  '将底板靠后的一排圆孔对准柜背，四周折边朝柜内。',
  '托起底板放回软垫。',
  'snap',
  [base],
  false,
  { icon: 'protect', text: '铺开包装纸板，避免钢板接触硬地面。' },
);
step(
  '扣好理线孔护圈',
  '从板面按入两只护圈，使槽口环抱孔缘。',
  '沿孔缘逐段挑起护圈。',
  'click-latch',
  grommets,
  false,
);
step(
  '立起两侧板',
  '将两侧卷边套住底板侧边，前卷边朝柜门。',
  '向外松开底板侧边。',
  'click-latch',
  walls,
  false,
);
step(
  '插入压筋背板',
  '顺两侧板的后槽推到底，确认底边卡在折边内。',
  '从后槽平稳抽出背板。',
  'slide-track',
  [back],
  false,
);
step(
  '定位中隔板',
  '将前后折边对正柜底中心，形成两个独立柜仓。',
  '托住中隔板并退出定位舌。',
  'click-latch',
  [divider],
  false,
);
step(
  '扣合柜顶',
  '将顶板依次扣在侧板、背板和中隔板上。',
  '托住柜顶并松开边沿卡点。',
  'click-latch',
  [top],
  false,
);
step('贴合四条柜脚', '把支腿安装片对到底板四角，脚垫朝外。', '托住底板后取下柜脚。', 'snap', legs, false);
step(
  '紧固支腿螺栓',
  '从底板内穿入螺栓，依次锁住四个安装片。',
  '扶住柜脚，逐一松开螺栓。',
  'screw',
  legBolts,
  false,
  undefined,
  'cam-bolt',
);
step(
  '扶正柜体并安放角码',
  '两人扶正柜体，让角码贴紧顶板后沿及墙面。',
  '扶稳柜体，解除墙端固定并取下角码。',
  'snap',
  anchors,
  true,
  { icon: 'two-people', text: '从两端抬起柜身，避免单条高脚承受全部重量。' },
  'wall-bracket',
);
step(
  '紧固防倾倒件',
  '固定角码柜端，再用适配墙体的紧固件固定墙端。',
  '扶稳柜体后旋出角码螺栓。',
  'screw',
  anchorBolts,
  true,
  { icon: 'wall', text: '墙端紧固件按墙体材质另配。' },
  'wall-bracket',
);
step(
  '挂入层板托钩',
  '在每个柜仓同一高度扣入四只托钩。',
  '卸下层板后拔出托钩。',
  'click-latch',
  hooks,
  true,
  undefined,
  'shelf-pin',
);
step('放入两块层板', '倾斜送入柜仓，再将四角平放到托钩上。', '斜向抬起层板取出。', 'snap', shelves, true);
step(
  '定位上下门轴',
  '将四枚插销放入外侧轴座，上销保持回缩。',
  '压回上销，抽出上下轴销。',
  'click-latch',
  hinges,
  true,
);
step(
  '挂上百叶双门',
  '百叶罩口朝下，先落下轴，再松开上销。',
  '托住门底，压回上销并提起门板。',
  'click-latch',
  doors,
  true,
  { icon: 'align', text: '确认上下轴都进入轴套，再放开门板。' },
);
step(
  '卡入两把钥匙锁芯',
  '从门外套入锁芯，使内侧锁舌转向柜门中央。',
  '开锁后松开卡圈并从门外退出锁芯。',
  'click-latch',
  locks,
  true,
);
// Hold both doors ajar while the cylinders are inserted, rotating around their actual hinge pins.
const lockStage = steps[steps.length - 1];
lockStage.partOverrides = {};
for (const [i, s] of signs.entries()) {
  const hinge = new THREE.Vector3(s * 0.569, 0.398, 0.181),
    angle = s * 0.56;
  for (const p of [doors[i], locks[i]]) {
    const v = new THREE.Vector3(...p.assembledPos)
      .sub(hinge)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), angle)
      .add(hinge);
    lockStage.partOverrides[p.id] = { pos: [v.x, v.y, v.z], rot: [0, angle, 0] };
  }
}
for (const c of lockStage.callouts!) c.pos = lockStage.partOverrides[c.partIds![0]].pos;
step(
  '插入钥匙检查门锁',
  '合上双门，插入各自的钥匙试转，确认锁舌扣住中央门框。',
  '先将两把锁解锁，再直线拔出钥匙。',
  'snap',
  keys,
  true,
);
export const ikeaPsModel: FurnitureModelDefinition = {
  meta: {
    id: prefix,
    series: 'IKEA PS',
    cnName: 'IKEA PS 储物柜',
    articleNumber: '902.514.52',
    category: 'storage',
    categoryLabel: '储物',
    dimensions: '119 × 40 × 63 cm',
    subtitle: '高脚百叶双门钢柜',
    materialSummary: '粉末涂层钢板、镀镍锁芯与塑料护线圈',
    difficulty: '适中',
    estimatedMinutes: 40,
    partCount: parts.filter((p) => p.category !== 'hardware').length,
    hardwareCount: parts.filter((p) => p.category === 'hardware').length,
    tagline: '百叶孔和钥匙锁沿双门成对排列，细方管高脚托起横向钢制柜身。',
    swatchHex: '#e7e8e4',
    floorRingRadius: 0.81,
    defaultCameraPos: [1.35, 0.99, 1.93],
    defaultCameraTarget: [0, height / 2, 0],
    heroCameraPos: [1.08, 0.79, 1.69],
    heroCameraTarget: [0, height / 2, 0],
  },
  parts,
  steps,
  buildTasks,
  prepGuide: {
    floorSpace: '预留一块约 2.6 m 宽的平整地面，按清单铺开组件。',
    people: '建议两人配合扶正柜体。',
    tools: [
      {
        id: 'hex',
        name: '内六角扳手',
        iconKind: 'allen-key',
        required: true,
        workaround: '可用同尺寸的内六角批头配手动起子。',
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
    unpackCameraPos: [
      0,
      Math.max(3.8, (cursorZ + rowDepth + 0.95) * 1.45),
      (cursorZ + rowDepth - 0.95) / 2 + 1.7,
    ],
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
        const group = new THREE.Group(),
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
          group.add(mesh);
          meshes.push(mesh);
          const line = new THREE.LineSegments(
            new THREE.EdgesGeometry(geo, 45),
            new THREE.LineBasicMaterial({ color: 0x959691, transparent: true, opacity: 0.24 }),
          );
          line.position.copy(mesh.position);
          line.rotation.copy(mesh.rotation);
          group.add(line);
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
