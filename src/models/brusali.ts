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
    usesAllenKey: members.some((p) => p.partCode === 'I'),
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

const prefix = 'ikea-00267607',
  height = 1.3,
  depth = 0.3;
const white = 0xf1f0e9,
  edge = 0xe1dfd5,
  insert = 0xe9e7de,
  resin = 0xcdcdc6,
  ribs = 0xb9bbb4,
  steel = 0xa8aba9,
  iron = 0x52565a,
  birch = 0xbfa078;
const metalColors = new Set([steel, iron]),
  wood = '白色覆膜板材';
const inside = 0.282,
  sideX = 0.291,
  topY = 1.29;
const jointY = [0.05, 0.247, 1.218];
const railZ = [0.107, -0.132, -0.132];
const centers = [0.277, 0.677, 1.077];
const axleZ = 0.105,
  pivotY = (i: number) => centers[i] - 0.159;
const sides = signs.map((s) => {
  // Cut the skirting-board relief from the rear lower corner before machining the sockets.
  const section: [number, number][] = [
    [-0.14, -0.64],
    [0.121, -0.64],
    [0.121, -0.569],
    [0.14, -0.569],
    [0.14, 0.64],
    [-0.14, 0.64],
  ];
  const profile = new THREE.Shape(section.map(([u, v]) => new THREE.Vector2(u, v)));
  for (const y of centers.map((_, i) => pivotY(i))) profile.holes.push(circle(-axleZ, y - 0.64, 0.0061));
  for (let j = 0; j < jointY.length; j++)
    for (const dy of [-0.015, 0.015])
      profile.holes.push(circle(-railZ[j], jointY[j] + dy - 0.64, dy < 0 ? 0.0041 : 0.0032));
  // The outer skin closes the blind bores. The inner layer carries the actual sockets.
  profile.holes.push(circle(-0.084, 1.261 - 0.64, 0.0076));
  const blank = new THREE.Shape(section.map(([u, v]) => new THREE.Vector2(u, v)));
  return part(
    'A',
    'side-' + s,
    '带踢脚线缺口的侧板',
    'panel',
    'panel-tall',
    [0.018, 1.28, 0.28],
    [s * sideX, 0.64, -0.002],
    [s * 0.29, 0, 0],
    [
      plate(profile, 0.012, white, [-s * 0.003, 0, 0], [0, q, 0]),
      plate(blank, 0.006, white, [s * 0.006, 0, 0], [0, q, 0]),
    ],
    wood,
  );
});
const dowels = signs.flatMap((s) =>
  [...jointY, topY].map((y, j) => {
    const cap = j === 3;
    return part(
      'B',
      'dowel-' + s + '-' + j,
      '定位木销',
      'hardware',
      'dowel',
      cap ? [0.008, 0.028, 0.008] : [0.028, 0.008, 0.008],
      cap ? [s * sideX, 1.28, -0.081] : [s * inside, y - 0.015, railZ[j] - 0.002],
      [s * 0.15, cap ? 0.17 : 0, 0.1],
      [
        rod(0.004, 0.028, birch, zero, cap ? zero : [0, 0, q]),
        ...[-0.008, 0, 0.008].map((t) =>
          rod(0.0041, 0.001, 0xad8c62, cap ? [0, t, 0] : [t, 0, 0], cap ? zero : [0, 0, q]),
        ),
      ],
      '榉木',
    );
  }),
);
const bolts = signs.flatMap((s) =>
  [...jointY, topY].map((y, j) => {
    const cap = j === 3,
      rot: Vec3 = cap ? zero : [0, 0, q];
    const p = part(
      'C',
      'cam-stud-' + s + '-' + j,
      '偏心连接螺杆',
      'hardware',
      'cam-bolt',
      cap ? [0.008, 0.031, 0.008] : [0.031, 0.008, 0.008],
      cap ? [s * sideX, 1.277, 0.082] : [s * (inside - 0.008), y + 0.015, railZ[j] - 0.002],
      [s * 0.19, cap ? 0.16 : 0, -0.05],
      [
        rod(0.003, 0.031, steel, zero, rot),
        rod(0.0044, 0.004, steel, cap ? [0, -0.013, 0] : [-s * 0.013, 0, 0], rot),
        ...[-0.003, 0, 0.003].map((t) =>
          rod(0.0035, 0.001, iron, cap ? [0, t + 0.008, 0] : [s * (t + 0.008), 0, 0], rot),
        ),
      ],
      '镀镍钢',
    );
    p.screwAxis = cap ? 'y' : 'x';
    return p;
  }),
);
const rails = jointY.map((y, i) => {
  const front = i === 0,
    z = railZ[i] - 0.002,
    h = front ? 0.092 : 0.078;
  const shape = rectangle(inside * 2, h, 0.0008);
  for (const s of signs) shape.holes.push(circle(s * (inside - 0.022), 0.015, 0.0076));
  const direction = front ? -1 : 1;
  return part(
    front ? 'D' : 'E',
    front ? 'plinth' : 'rear-rail-' + i,
    front ? '前踢脚板' : '后背拉条',
    front ? 'panel' : 'rail',
    front ? 'plinth' : 'rail-label',
    [inside * 2, h, 0.018],
    [0, y, z],
    [0, i === 2 ? 0.16 : -0.1, front ? 0.21 : -0.22],
    [
      plate(shape, 0.012, white, [0, 0, direction * 0.003]),
      box(inside * 2, h, 0.006, edge, [0, 0, -direction * 0.006]),
    ],
    wood,
  );
});
const top = part(
  'F',
  'top',
  '外挑顶板',
  'panel',
  'panel-wide',
  [0.61, 0.02, 0.3],
  [0, topY, 0],
  [0, 0.24, 0],
  [box(0.61, 0.016, 0.3, white, [0, 0.002, 0]), box(0.604, 0.004, 0.294, edge, [0, -0.008, 0])],
  wood,
);
const cams = bolts.map((p, i) => {
  const cap = i % 4 === 3,
    s = Math.sign(p.assembledPos[0]),
    j = i % 4,
    front = j === 0;
  const rotation: Vec3 = cap ? [0, 0, s * q] : [front ? -q : q, 0, 0];
  const pos: Vec3 = cap
    ? [s * (inside + 0.0055), 1.261, 0.082]
    : [s * (inside - 0.022), jointY[j] + 0.015, railZ[j] - 0.002 + (front ? -0.0035 : 0.0035)];
  const c = part(
    'G',
    'cam-' + i,
    '十字槽偏心轮',
    'hardware',
    'cam-lock',
    [0.015, 0.011, 0.015],
    pos,
    [s * 0.11, 0.08, front ? 0.12 : -0.12],
    [
      rod(0.0075, 0.011, steel),
      box(0.009, 0.0005, 0.0014, iron, [0, 0.0055, 0]),
      box(0.0014, 0.0005, 0.007, iron, [0, 0.0055, 0]),
    ],
    '镀锌钢',
  );
  c.assembledRot = rotation;
  c.screwAxis = cap ? 'x' : 'z';
  return c;
});
const anchors = signs.map((s) => bracket('anchor-' + s, 'H', [s * 0.214, 1.262, -0.131]));
const anchorBolts = anchors.map((p, i) => {
  const b = fastener('I', 'anchor-bolt-' + i, '柜端角码螺栓', 1, [p.assembledPos[0], 1.278, -0.131], steel, [
    p.explodeOffset[0],
    0.15,
    -0.15,
  ]);
  b.assembledRot = [0, 0, -q];
  b.screwAxis = 'y';
  return b;
});
const pins = centers.flatMap((_, i) =>
  signs.map((s) =>
    part(
      'J',
      'axle-' + i + '-' + s,
      '带肩翻斗轴销',
      'hardware',
      'shelf-pin',
      [0.027, 0.018, 0.018],
      [s * 0.279, pivotY(i), axleZ - 0.002],
      [s * 0.18, 0.045, 0.13],
      [rod(0.0058, 0.027, steel, zero, [0, 0, q]), rod(0.009, 0.003, iron, [-s * 0.003, 0, 0], [0, 0, q])],
      '镀镍钢',
    ),
  ),
);
// The cheek is an elliptical sector in side elevation. Radial windows reveal the
// shelf channels, and the concentric boss fits over the cabinet's shoulder pin.
function cheek() {
  const shell = new THREE.Shape();
  shell.moveTo(-0.02, -0.015);
  shell.lineTo(0.205, -0.015);
  shell.bezierCurveTo(0.233, 0.063, 0.155, 0.252, 0.015, 0.307);
  shell.quadraticCurveTo(-0.014, 0.316, -0.02, 0.296);
  shell.closePath();
  shell.holes.push(circle(0, 0, 0.0062));
  for (const [u, v, w, h] of [
    [0.047, 0.088, 0.049, 0.091],
    [0.112, 0.059, 0.039, 0.061],
    [0.023, 0.206, 0.03, 0.085],
  ]) {
    const hole = rectangle(w, h, 0.01);
    shell.holes.push(new THREE.Path(hole.getPoints(6).map((pt) => pt.add(new THREE.Vector2(u, v)))));
  }
  return shell;
}
const bins = centers.map((y, i) => {
  const pivot = pivotY(i),
    facadeZ = 0.141;
  const front = part(
    'K',
    'front-' + i,
    '翻斗框式前板',
    'panel',
    'panel-wide',
    [0.56, 0.393, 0.016],
    [0, y, facadeZ],
    [0, (i - 1) * 0.07, 0.29 + i * 0.07],
    [
      box(0.56, 0.393, 0.009, insert, [0, 0, -0.0035]),
      ...signs.flatMap((s) => [
        box(0.039, 0.393, 0.008, white, [s * 0.2605, 0, 0.004]),
        box(0.482, 0.04, 0.008, white, [0, s * 0.1765, 0.004]),
      ]),
    ],
    wood,
  );
  const wings = signs.map((s) =>
    part(
      'L',
      'cheek-' + i + '-' + s,
      '扇形侧翼导架',
      'frame',
      'frame-left',
      [0.011, 0.332, 0.249],
      [s * 0.271, pivot, axleZ - 0.002],
      [s * 0.22, (i - 1) * 0.09, 0.2],
      [
        plate(cheek(), 0.005, resin, zero, [0, q, 0]),
        // Twin rails form the partition channel; the front return fastens to the door.
        ...signs.map((k) =>
          box(0.006, 0.235, 0.004, ribs, [-s * 0.0035, 0.118, -0.089 + k * 0.007], [-0.17, 0, 0]),
        ),
        box(0.008, 0.004, 0.203, ribs, [-s * 0.004, -0.015, -0.095]),
        box(0.011, 0.294, 0.012, resin, [-s * 0.004, 0.143, 0.024]),
        ...[0.034, 0.252].map((v) => rod(0.004, 0.004, steel, [-s * 0.003, v, 0.027], [q, 0, 0])),
        {
          geo: () => new THREE.TorusGeometry(0.01, 0.0022, 8, 24),
          color: ribs,
          pos: [-s * 0.003, 0, 0] as Vec3,
          rot: [0, q, 0] as Vec3,
        },
      ],
      '注塑聚丙烯',
    ),
  );
  // The wing origin sits on the pivot. Centre its flat-lay footprint in the tray.
  for (const wing of wings) {
    wing.unpackPos![0] += 0.144;
    wing.unpackPos![2] += 0.09;
  }
  const floor = part(
    'M',
    'scoop-' + i,
    '翻斗承鞋底板',
    'panel',
    'panel-wide',
    [0.539, 0.009, 0.206],
    [0, pivot - 0.009, 0.008],
    [0, (i - 1) * 0.09, 0.22 + i * 0.035],
    [box(0.539, 0.009, 0.206, insert)],
    wood,
  );
  const middle = part(
    'N',
    'separator-' + i,
    '翻斗中隔板',
    'panel',
    'panel-wide',
    [0.538, 0.238, 0.009],
    [0, pivot + 0.118, 0.014],
    [0, (i - 1) * 0.08, 0.32 + i * 0.035],
    [box(0.538, 0.238, 0.009, edge)],
    wood,
  );
  middle.assembledRot = [-0.17, 0, 0];
  const knob = part(
    'O',
    'pull-' + i,
    '圆形金属拉手',
    'hardware',
    'screw',
    [0.027, 0.027, 0.023],
    [0, y + 0.149, 0.151],
    [0, (i - 1) * 0.08, 0.48 + i * 0.025],
    [
      rod(0.0025, 0.016, steel, [0, 0, -0.009], [q, 0, 0]),
      rod(0.006, 0.01, iron, [0, 0, 0.002], [q, 0, 0]),
      rod(0.011, 0.003, steel, [0, 0, -0.001], [q, 0, 0]),
      {
        geo: () => new THREE.SphereGeometry(0.0135, 24, 12).scale(1, 1, 0.49),
        color: steel,
        pos: [0, 0, 0.012],
        rot: zero,
      },
    ],
    '拉丝金属',
  );
  knob.unpackPos![1] = 0.021;
  knob.screwAxis = 'z';
  return { front, wings, floor, middle, knob, pivot };
});
step(
  '定位两块高侧板',
  '侧板后下角的缺口朝墙，翻斗轴孔朝向柜内。',
  '将两块侧板平放于软垫。',
  'snap',
  sides,
  false,
  { icon: 'protect', text: '用纸板垫住侧板边缘，防止搬动时崩边。' },
);
step(
  '敲入定位木销',
  '在顶板和横档接头轻敲木销，留出外露定位段。',
  '顺孔轴拔出木销。',
  'tap-hammer',
  dowels,
  false,
  undefined,
  'dowel-tap',
);
step(
  '拧入偏心螺杆',
  '在横档端部和柜顶定位孔拧入螺杆，保持杆头外露。',
  '用起子反向旋出偏心螺杆。',
  'screw',
  bolts,
  false,
  undefined,
  'cam-bolt',
);
step(
  '合拢踢脚板与后拉条',
  '踢脚板向前，两条背拉条向后，对准木销与螺杆合拢侧板。',
  '松开两侧接头后取出踢脚板和背拉条。',
  'snap',
  rails,
  false,
);
step(
  '盖上外挑顶板',
  '将顶板垂直套上两侧板顶端，检查左右出沿相等。',
  '托住顶板两端退出定位销。',
  'snap',
  [top],
  false,
);
step(
  '锁住偏心轮',
  '箭头指向螺杆头，逐颗转至接缝合拢。',
  '反向旋松偏心轮再取出。',
  'cam-lock',
  cams,
  false,
  { icon: 'align', text: '先检查柜框对角齐平，再锁紧接头。' },
  'cam-lock',
);
step(
  '扶正鞋柜并定位角码',
  '两人握住柜体两侧扶正，靠墙定位顶部角码。',
  '扶稳柜体，松开墙端连接，卸下角码。',
  'snap',
  anchors,
  true,
  { icon: 'two-people', text: '高窄柜体需有人持续扶稳，直到墙端固定完成。' },
  'wall-bracket',
);
step(
  '固定柜顶与墙面',
  '紧固角码柜端，再按墙体材质选配锚栓固定墙端。',
  '由一人扶住柜体，另一人卸下角码螺栓。',
  'screw',
  anchorBolts,
  true,
  { icon: 'wall', text: '先固定墙端，再安装和打开翻斗。' },
  'wall-bracket',
);
step(
  '压入三层翻斗轴销',
  '从柜内把六枚轴销压入侧板，轴肩朝向翻斗。',
  '卸下翻斗后平直拔出轴销。',
  'click-latch',
  pins,
  true,
  undefined,
  'shelf-pin',
);
for (const [i, bin] of bins.entries()) {
  const label = ['下层', '中层', '上层'][i];
  step(
    '挂接' + label + '翻斗',
    '将两片扇形侧翼装在前板背后，并把轴孔扣到同层轴销上。',
    '托住前板，将侧翼从两端轴销退出。',
    'click-latch',
    [bin.front, ...bin.wings],
    true,
  );
  step(
    '滑入' + label + '底板和中隔板',
    '轻开翻斗，沿两侧翼的导槽滑入承鞋底板和中隔板。',
    '轻开翻斗，再沿导槽抽出中隔板和底板。',
    'slide-track',
    [bin.floor, bin.middle],
    true,
    i === 0 ? { icon: 'align', text: '两片板的左右端须同时入槽。' } : undefined,
  );
  const stage = steps[steps.length - 1],
    hinge = new THREE.Vector3(0, bin.pivot, axleZ - 0.002),
    a = 0.41;
  const axis = new THREE.Vector3(1, 0, 0);
  stage.partOverrides = {};
  for (const p of [bin.front, ...bin.wings, bin.floor, bin.middle]) {
    const v = new THREE.Vector3(...p.assembledPos).sub(hinge).applyAxisAngle(axis, a).add(hinge);
    stage.partOverrides[p.id] = {
      pos: [v.x, v.y, v.z],
      rot: [p.assembledRot[0] + a, p.assembledRot[1], p.assembledRot[2]],
    };
  }
  for (const callout of stage.callouts!) callout.pos = stage.partOverrides[callout.partIds![0]].pos;
}
step(
  '拧上圆形金属拉手',
  '将三只拉手固定在各翻斗上缘，逐层试开、关回后再试下一层。',
  '扶住前板并逐只旋下拉手。',
  'screw',
  bins.map((b) => b.knob),
  true,
  { icon: 'protect', text: '试开时手指避开侧翼与柜侧之间的夹口。' },
);
export const brusaliModel: FurnitureModelDefinition = {
  meta: {
    id: prefix,
    series: 'BRUSALI',
    cnName: '布鲁萨里 三门鞋柜',
    articleNumber: '002.676.07',
    category: 'storage',
    categoryLabel: '储物',
    dimensions: '61 × 30 × 130 cm',
    subtitle: '三层翻斗式鞋柜',
    materialSummary: '白色覆膜板材、注塑侧翼、金属拉手及偏心连接件',
    difficulty: '适中',
    estimatedMinutes: 55,
    partCount: parts.filter((p) => p.category !== 'hardware').length,
    hardwareCount: parts.filter((p) => p.category === 'hardware').length,
    tagline: '三道框式前板各带一只圆拉手；翻开前板，侧翼沿轴转动，露出隔成两排的鞋斗。',
    swatchHex: '#f1f0e9',
    floorRingRadius: 0.66,
    defaultCameraPos: [1.27, 1.18, 2.09],
    defaultCameraTarget: [0, height / 2, 0],
    heroCameraPos: [1, 1.1, 1.92],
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
        id: 'driver',
        name: '十字螺丝刀',
        iconKind: 'screwdriver',
        required: true,
        workaround: '可用装十字批头的手动起子。',
      },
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
