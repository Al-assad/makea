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

const prefix = 'lixhult',
  height = 0.82,
  depth = 0.35;
const paint = 0x9aaeb5,
  inner = 0xadbec2,
  trim = 0x849aa2,
  steel = 0xafb7b6,
  dark = 0x353d40;
const metalColors = new Set([steel, trim]);
const sheet = '粉末涂层钢板',
  zinc = '镀锌钢';
function tray(code: string, id: string, name: string, w: number, d: number, y: number, lip: number) {
  return part(
    code,
    id,
    name,
    'panel',
    'panel-wide',
    [w, 0.014, d],
    [0, y, 0],
    [0, lip * -0.22, 0],
    [
      box(w, 0.0018, d, paint),
      ...signs.flatMap((s) => [
        box(w, 0.013, 0.0018, trim, [0, lip * 0.006, s * (d / 2 - 0.001)]),
        box(0.0018, 0.013, d - 0.004, inner, [s * (w / 2 - 0.001), lip * 0.006, 0]),
      ]),
    ],
    sheet,
  );
}
const base = tray('A', 'base', '折边柜底', 0.348, 0.348, 0.266, 1);
const sides = signs.map((s) =>
  part(
    'B',
    'side-' + s,
    '卷边侧板',
    'panel',
    'panel-tall',
    [0.013, 0.548, 0.344],
    [s * 0.174, 0.542, 0],
    [s * 0.27, 0, 0],
    [
      box(0.002, 0.548, 0.344, paint),
      ...signs.map((f) => box(0.014, 0.548, 0.002, trim, [-s * 0.006, 0, f * 0.171])),
      ...[-0.09, 0, 0.09].flatMap((y) =>
        signs.map((f) => box(0.004, 0.009, 0.018, inner, [-s * 0.003, y, f * 0.113])),
      ),
    ],
    sheet,
  ),
);
const rear = part(
  'C',
  'back',
  '压筋钢背板',
  'panel',
  'back-panel',
  [0.344, 0.545, 0.007],
  [0, 0.542, -0.171],
  [0, 0, -0.24],
  [
    box(0.344, 0.545, 0.0016, inner),
    ...signs.map((s) => box(0.009, 0.516, 0.005, paint, [s * 0.142, 0, 0.002])),
  ],
  sheet,
);
const cap = tray('D', 'cap', '折边柜顶', 0.35, 0.35, 0.819, -1);
const tabs = (top: boolean) =>
  signs.flatMap((s) =>
    signs.map((f) =>
      part(
        top ? 'F' : 'E',
        (top ? 'upper' : 'lower') + '-tab-' + s + '-' + f,
        top ? '上沿锁片' : '底沿锁片',
        'hardware',
        'shelf-pin',
        [0.009, 0.016, 0.012],
        [s * 0.168, top ? 0.811 : 0.274, f * 0.125],
        [s * 0.12, top ? 0.19 : -0.15, f * 0.08],
        [box(0.002, 0.014, 0.012, steel), box(0.008, 0.002, 0.012, steel, [-s * 0.003, -0.006, 0])],
        zinc,
      ),
    ),
  );
const low = tabs(false),
  high = tabs(true);
const legs = signs.flatMap((s) =>
  signs.map((f) =>
    part(
      'G',
      'leg-' + s + '-' + f,
      '细方管支腿',
      'leg',
      'foot',
      [0.027, 0.266, 0.027],
      [s * 0.148, 0.133, f * 0.144],
      [s * 0.14, -0.16, f * 0.13],
      [
        box(0.018, 0.256, 0.018, trim),
        box(0.019, 0.006, 0.019, dark, [0, -0.13, 0]),
        box(0.027, 0.005, 0.027, paint, [0, 0.13, 0]),
      ],
      sheet,
    ),
  ),
);
const screws = legs.map((l, i) =>
  part(
    'H',
    'leg-screw-' + i,
    '支腿固定螺钉',
    'hardware',
    'screw',
    [0.012, 0.022, 0.012],
    [l.assembledPos[0], 0.26, l.assembledPos[2]],
    [l.explodeOffset[0], 0.12, l.explodeOffset[2]],
    [
      rod(0.003, 0.019, steel),
      rod(0.006, 0.003, steel, [0, 0.009, 0]),
      box(0.008, 0.0006, 0.0013, dark, [0, 0.0106, 0]),
      box(0.0013, 0.0006, 0.006, dark, [0, 0.0106, 0]),
    ],
    zinc,
  ),
);
const pins = signs.flatMap((s) =>
  signs.map((f) =>
    part(
      'I',
      'support-' + s + '-' + f,
      '层板挂钩',
      'hardware',
      'shelf-pin',
      [0.016, 0.014, 0.012],
      [s * 0.166, 0.539, f * 0.113],
      [s * 0.1, 0.04, f * 0.1],
      [box(0.002, 0.014, 0.012, steel), box(0.015, 0.002, 0.012, steel, [-s * 0.006, 0, 0])],
      zinc,
    ),
  ),
);
const shelf = tray('J', 'shelf', '折边活动层板', 0.333, 0.307, 0.553, -1);
const magnet = part(
  'K',
  'catch',
  '磁吸门碰',
  'hardware',
  'shelf-pin',
  [0.034, 0.013, 0.019],
  [0.126, 0.802, 0.156],
  [0.08, 0.08, 0.12],
  [
    box(0.034, 0.013, 0.018, dark),
    ...signs.map((s) => box(0.009, 0.008, 0.002, steel, [s * 0.009, 0, 0.009])),
  ],
  '磁铁与钢壳',
);
const pivots = signs.map((s) =>
  part(
    'L',
    'pivot-' + s,
    '门轴插销',
    'hardware',
    'shelf-pin',
    [0.012, 0.022, 0.012],
    [-0.157, 0.541 + s * 0.263, 0.157],
    [-0.09, s * 0.14, 0.1],
    [rod(0.0035, 0.022, steel), rod(0.006, 0.004, dark)],
    zinc,
  ),
);
const door = part(
  'M',
  'door',
  '折边单开门',
  'panel',
  'door',
  [0.335, 0.531, 0.014],
  [0, 0.542, 0.172],
  [0, 0, 0.28],
  [
    box(0.335, 0.531, 0.002, paint),
    ...signs.flatMap((s) => [
      box(0.002, 0.53, 0.013, trim, [s * 0.166, 0, -0.006]),
      box(0.332, 0.002, 0.013, inner, [0, s * 0.264, -0.006]),
    ]),
    box(0.03, 0.012, 0.002, steel, [0.126, 0.26, -0.002]),
  ],
  sheet,
);
const knob = part(
  'N',
  'pull',
  '圆柱拉手',
  'hardware',
  'screw',
  [0.021, 0.021, 0.021],
  [0.132, 0.62, 0.181],
  [0.08, 0, 0.33],
  [rod(0.005, 0.015, steel, zero, [q, 0, 0]), rod(0.0105, 0.009, trim, [0, 0, 0.008], [q, 0, 0])],
  sheet,
);
for (const p of screws) p.screwAxis = 'y';
knob.screwAxis = 'z';
step('铺好柜底', '折边向上，将底板放在包装纸板上。', '托起底板并收好。', 'snap', [base], false, {
  icon: 'protect',
  text: '在钢板下铺好软垫，避免刮伤涂层。',
});
step('扣入两侧板', '前后卷边朝内，对正底板槽口。', '向外松开侧板下沿。', 'click-latch', sides, false);
step(
  '折紧底沿锁片',
  '从内侧轻敲四个折片，使折片贴住底沿。',
  '从内侧松开底沿锁片。',
  'tap-hammer',
  low,
  false,
);
step('插入压筋背板', '沿两侧后卷边滑入，确认底边落槽。', '沿后卷边抽出背板。', 'slide-track', [rear], false);
step('合上柜顶', '从柜顶端套住两侧板与背板上缘。', '托住柜顶沿接缝退出。', 'snap', [cap], false);
step('扣紧上沿锁片', '按下四角锁片，检查顶盖与侧板齐平。', '松开四角锁片。', 'click-latch', high, false);
step('定位四条方管腿', '把支腿上端的方形安装座贴到底板。', '托住柜底取下方管腿。', 'snap', legs, false);
step(
  '紧固支腿螺钉',
  '从柜内交替拧紧四角，检查脚垫均朝地面。',
  '扶住每条支腿再撤出螺钉。',
  'screw',
  screws,
  false,
);
step(
  '扶正柜体并装层板挂钩',
  '两人扶正柜体，在同一高度扣入四只挂钩。',
  '托住挂钩短边并退出侧板。',
  'click-latch',
  pins,
  true,
  { icon: 'two-people', text: '扶住侧板翻转，避免让单条腿承受柜重。' },
  'shelf-pin',
);
step(
  '落入活动层板',
  '将层板稍倾斜送入，再水平落到四只挂钩上。',
  '托起层板前缘并斜向取出。',
  'snap',
  [shelf],
  true,
);
step('卡入磁吸门碰', '将磁吸面朝向门背，卡在顶板前沿。', '松开门碰卡脚。', 'click-latch', [magnet], true);
step(
  '定位上下门轴',
  '将两枚轴销放入左前角轴座，压住上轴。',
  '按住上轴后抽离轴销。',
  'click-latch',
  pivots,
  true,
);
step(
  '挂上折边柜门',
  '先落下轴，再把上轴对准门边轴套后松手。',
  '托住柜门并压回上轴，抬门退出。',
  'snap',
  [door],
  true,
  { icon: 'align', text: '托住门底，直到上下轴都进入轴套。' },
);
step('旋紧圆柱拉手', '从门外旋紧拉手，轻关柜门检查磁吸。', '扶住门板旋下圆柱拉手。', 'screw', [knob], true);
export const lixhultModel: FurnitureModelDefinition = {
  meta: {
    id: prefix,
    series: 'LIXHULT',
    cnName: '利克胡 金属柜',
    articleNumber: '004.765.21',
    category: 'storage',
    categoryLabel: '储物',
    dimensions: '35 × 35 × 82 cm',
    subtitle: '蓝灰折边钢柜',
    materialSummary: '烤漆钢板、镀锌钢件与磁吸门碰',
    difficulty: '适中',
    estimatedMinutes: 30,
    partCount: parts.filter((p) => p.category !== 'hardware').length,
    hardwareCount: parts.filter((p) => p.category === 'hardware').length,
    tagline: '四根细方管托起蓝灰柜身，折边单门在磁吸门碰上轻轻合拢。',
    swatchHex: '#9aaeb5',
    floorRingRadius: 0.48,
    defaultCameraPos: [0.92, 0.85, 1.42],
    defaultCameraTarget: [0, 0.41, 0],
    heroCameraPos: [0.79, 0.74, 1.21],
    heroCameraTarget: [0, 0.41, 0],
  },
  parts,
  steps,
  buildTasks,
  prepGuide: {
    floorSpace: '预留约 2.6 × 2.4 m 平整地面，铺开包装纸板。',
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
    unpackCameraPos: [0, 3.65, 1.55],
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
            new THREE.LineBasicMaterial({ color: 0x686b6b, transparent: true, opacity: 0.24 }),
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
