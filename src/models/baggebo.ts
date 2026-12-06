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
function footPlug(id: string, x: number, z: number, tube: number, offset: Vec3) {
  return part(
    'B',
    id,
    '防滑脚塞',
    'hardware',
    'foot',
    [tube, 0.017, tube],
    [x, 0.003, z],
    offset,
    [
      box(tube + 0.0004, 0.0055, tube + 0.0004, plastic),
      box(tube - 0.003, 0.013, tube - 0.003, plastic, [0, 0.008, 0]),
      ...[0.005, 0.01].map((y) => box(tube - 0.0015, 0.0016, tube - 0.0015, plastic, [0, y, 0])),
    ],
    '模压塑料',
  );
}

const prefix = 'baggebo',
  height = 1.16,
  depth = 0.25;
const paint = 0xe9e9e3,
  edgePaint = 0xdadbd4,
  bright = 0xf4f3eb,
  metal = 0xa8aaa7,
  plastic = 0xa3a49f;
const metalColors = new Set([metal]);
const steel = '粉末涂层钢板',
  levels = [0.105, 0.445, 0.785, 1.139];
const postX = 0.29,
  postZ = 0.115,
  tube = 0.017;

// Perforate each face through the sheet. Each tile meets the next on a square
// perimeter, while the inner octagon forms the cut edge of the punched hole.
function punchedSheet(w: number, h: number) {
  const nx = Math.round(w / 0.019),
    ny = Math.round(h / 0.019);
  const dx = w / nx;
  const dy = h / ny;
  const vertices: number[] = [],
    indices: number[] = [];
  for (let row = 0; row < ny; row++)
    for (let col = 0; col < nx; col++) {
      const cx = (col + 0.5) * dx - w / 2,
        cy = (row + 0.5) * dy - h / 2,
        base = vertices.length / 3;
      for (let ring = 0; ring < 4; ring++)
        for (let j = 0; j < 8; j++) {
          const a = (j * Math.PI) / 4,
            c = Math.cos(a),
            s = Math.sin(a),
            outer = ring === 0 || ring === 3;
          const k = outer ? 1 / Math.max(Math.abs(c), Math.abs(s)) : 0.88;
          vertices.push(cx + dx * 0.5 * c * k, cy + dy * 0.5 * s * k, ring < 2 ? 0.00055 : -0.00055);
        }
      for (let ring = 0; ring < 3; ring++)
        for (let j = 0; j < 8; j++) {
          const a = base + 8 * ring + j,
            b = base + 8 * ring + ((j + 1) % 8);
          indices.push(a, b, b + 8, a, b + 8, a + 8);
        }
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}
function eyePlate(w: number, h: number, holes: number[], radius: number, t: number) {
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2, -h / 2);
  shape.lineTo(w / 2, -h / 2);
  shape.lineTo(w / 2, h / 2);
  shape.lineTo(-w / 2, h / 2);
  shape.closePath();
  for (const y of holes) {
    const hole = new THREE.Path();
    hole.absarc(0, y, radius, 0, Math.PI * 2, true);
    shape.holes.push(hole);
  }
  return new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false, curveSegments: 10 }).translate(
    0,
    0,
    -t / 2,
  );
}
const poles = signs.flatMap((s) =>
  signs.map((f) =>
    part(
      'A',
      'post-' + s + '-' + f,
      '方管立柱',
      'frame',
      'panel-tall',
      [tube, 1.154, tube],
      [s * postX, 0.583, f * postZ],
      [s * 0.19, 0, f * 0.12],
      [
        ...signs.flatMap((k) => [
          {
            geo: () =>
              eyePlate(
                tube,
                1.154,
                levels.map((y) => y - 0.583 - 0.009),
                0.0032,
                0.0013,
              ),
            color: paint,
            pos: [k * (tube / 2 - 0.00065), 0, 0] as Vec3,
            rot: [0, q, 0] as Vec3,
          },
          box(tube - 0.0026, 1.154, 0.0013, paint, [0, 0, k * (tube / 2 - 0.00065)]),
        ]),
        box(tube - 0.001, 0.002, tube - 0.001, bright, [0, 0.575, 0]),
      ],
      '白色粉末涂层钢管',
    ),
  ),
);
const feet = poles.map((p, i) =>
  footPlug('plug-' + i, p.assembledPos[0], p.assembledPos[2], tube, [
    p.explodeOffset[0],
    -0.12,
    p.explodeOffset[2],
  ]),
);
function screen(code: string, id: string, name: string, w: number, side: number) {
  const h = 1.038,
    pos: Vec3 = side ? [side * postX, 0.625, 0] : [0, 0.625, -postZ];
  const rot: Vec3 = side ? [0, q, 0] : zero;
  const pieces: Solid[] = [{ geo: () => punchedSheet(w, h), color: paint, pos: zero, rot }];
  for (const s of signs) {
    pieces.push(
      box(0.009, h + 0.012, 0.004, edgePaint, side ? [0, 0, (-s * w) / 2] : [(s * w) / 2, 0, 0], rot),
      box(w + 0.009, 0.009, 0.005, bright, [0, (s * h) / 2, 0], rot),
    );
  }
  return part(
    code,
    id,
    name,
    'panel',
    side ? 'panel-tall' : 'back-panel',
    side ? [0.005, h + 0.012, w + 0.009] : [w + 0.009, h + 0.012, 0.005],
    pos,
    side ? [side * 0.27, 0, 0.025] : [0, 0, -0.26],
    pieces,
    steel,
  );
}
const sides = signs.map((s) => screen('C', 'side-screen-' + s, '冲孔侧网板', postZ * 2 - tube, s));
const back = screen('D', 'rear-screen', '冲孔背网板', postX * 2 - tube, 0);
const shelfWidth = postX * 2 - tube,
  shelfDepth = 0.243;
const shelves = levels.map((y, i) =>
  part(
    'E',
    'shelf-' + i,
    '折边钢搁板',
    'panel',
    'panel-wide',
    [shelfWidth, 0.018, shelfDepth],
    [0, y, 0],
    [0, 0.1 * (i - 1.5), 0.14 + 0.065 * i],
    [
      box(shelfWidth, 0.0018, shelfDepth, bright),
      ...signs.flatMap((s) => [
        box(shelfWidth, 0.017, 0.0018, paint, [0, -0.008, s * (shelfDepth / 2 - 0.001)]),
        box(shelfWidth, 0.0018, 0.006, edgePaint, [0, -0.016, s * (shelfDepth / 2 - 0.003)]),
        {
          geo: () =>
            eyePlate(0.017, shelfDepth - 0.004, [-postZ, postZ], 0.0031, 0.002)
              .rotateZ(q)
              .rotateY(q),
          color: paint,
          pos: [s * (shelfWidth / 2 - 0.001), -0.009, 0] as Vec3,
          rot: zero,
        },
      ]),
    ],
    steel,
  ),
);
for (const shelf of shelves) shelf.unpackPos![1] = 0.021;
const bolts = levels.map((y, i) =>
  signs.flatMap((s) =>
    signs.map((f) =>
      fastener(
        'F',
        'bolt-' + i + '-' + s + '-' + f,
        '内六角搁板螺栓',
        s,
        [s * (postX + tube / 2), y - 0.009, f * postZ],
        metal,
        [s * (0.27 + i * 0.018), 0.03 * (i - 1.5), f * 0.13],
      ),
    ),
  ),
);
const brackets = signs.map((s) =>
  part(
    'G',
    'angle-' + s,
    '上墙防倾倒角码',
    'hardware',
    'wall-bracket',
    [0.024, 0.032, 0.034],
    [s * 0.225, 1.124, -0.11],
    [s * 0.09, 0.18, -0.15],
    [
      {
        geo: () => eyePlate(0.024, 0.032, [0.003], 0.0035, 0.002),
        color: metal,
        pos: [0, 0, -0.016],
        rot: zero,
      },
      {
        geo: () => eyePlate(0.024, 0.032, [0], 0.003, 0.002),
        color: metal,
        pos: [0, 0.014, 0],
        rot: [q, 0, 0],
      },
    ],
    '镀锌钢',
  ),
);
const anchorScrews = brackets.map((p, i) => {
  const b = fastener('H', 'angle-bolt-' + i, '角码固定螺栓', 1, [p.assembledPos[0], 1.141, -0.11], metal, [
    p.explodeOffset[0],
    0.24,
    -0.17,
  ]);
  b.assembledRot = [0, 0, q];
  b.screwAxis = 'y';
  return b;
});
step(
  '平放四根立柱',
  '在包装纸板上排好前后立柱，将层板孔朝向相对的一根立柱。',
  '将四根立柱移回软垫。',
  'snap',
  poles,
  false,
  { icon: 'protect', text: '垫住立柱两端，避免涂层直接接触硬地面。' },
);
step(
  '压入四只脚塞',
  '从立柱底端压入脚塞，直到凸肩贴住管口。',
  '从管口平直拔出脚塞。',
  'click-latch',
  feet,
  false,
);
step(
  '扣合左右网板',
  '沿侧网板包边将两块网板装入前后立柱之间。',
  '依次松开侧边并托住网板。',
  'click-latch',
  sides,
  false,
);
step('嵌入后网板', '托住后网板两侧包边，沿后柱定位并合拢。', '从后柱间抬出网板。', 'snap', [back], false);
for (const [i, shelf] of shelves.entries()) {
  const label = ['底层', '第二层', '第三层', '顶层'][i];
  step(
    '装入' + label + '搁板',
    '将折边朝下，对齐' + label + '四角与立柱的孔位。',
    '扶住两端取出' + label + '搁板。',
    'snap',
    [shelf],
    false,
  );
  step(
    '锁紧' + label + '四角螺栓',
    '用内六角扳手交替拧紧' + label + '四角，使板边贴合立柱。',
    '托住' + label + '搁板，逐枚旋出螺栓。',
    'screw',
    bolts[i],
    false,
    i === 0 ? { icon: 'align', text: '先让四角螺纹都咬合，再交替拧紧。' } : undefined,
    i === 0 ? 'cam-bolt' : undefined,
  );
}
step(
  '扶正并定位防倾倒角码',
  '两人扶正架体，把角码放在顶板后缘，墙孔朝后。',
  '扶住架体，解除墙端连接再取下角码。',
  'snap',
  brackets,
  true,
  { icon: 'two-people', text: '抬起架体时握住立柱，避免挤压薄网板。' },
  'wall-bracket',
);
step(
  '固定顶板与墙端',
  '用螺栓固定角码的水平翼，再用匹配墙体的紧固件固定竖翼。',
  '托住架体后松开角码螺栓。',
  'screw',
  anchorScrews,
  true,
  { icon: 'wall', text: '墙端螺钉和锚栓按墙体材质另配。固定后再放物品。' },
  'wall-bracket',
);
export const baggeboModel: FurnitureModelDefinition = {
  meta: {
    id: prefix,
    series: 'BAGGEBO',
    cnName: '巴格布 金属搁架',
    articleNumber: '604.838.73',
    category: 'shelf',
    categoryLabel: '搁架',
    dimensions: '60 × 25 × 116 cm',
    subtitle: '白色冲孔网板四层搁架',
    materialSummary: '粉末涂层钢、内六角螺栓与塑料脚塞',
    difficulty: '适中',
    estimatedMinutes: 35,
    partCount: parts.filter((p) => p.category !== 'hardware').length,
    hardwareCount: parts.filter((p) => p.category === 'hardware').length,
    tagline: '光线透过两侧和背面的冲孔钢网，四层薄搁板沿细方柱排列。',
    swatchHex: '#e9e9e3',
    floorRingRadius: 0.65,
    defaultCameraPos: [1.19, 1.19, 1.95],
    defaultCameraTarget: [0, height / 2, 0],
    heroCameraPos: [1, 1.06, 1.71],
    heroCameraTarget: [0, height / 2, 0],
  },
  parts,
  steps,
  buildTasks,
  prepGuide: {
    floorSpace: '预留约 2.6 × 3.8 m 平整地面，铺开包装纸板。',
    people: '建议两人配合扶正搁架。',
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
    unpackCameraPos: [0, 5, (cursorZ + rowDepth - 0.95) / 2 + 1.7],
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
