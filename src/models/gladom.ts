import * as THREE from 'three';
import {
  createHexScrewGroup,
  createStudioMaterialPalette,
  finalizeBuiltPart,
  type StudioMaterialPalette,
  type StudioSurfaceKey,
} from '../three/materials';
import type {
  BuildInteractionKind,
  BuildTask,
  BuiltPartObject,
  FurnitureModelDefinition,
  PartPose,
  PartSpec,
  PrepGuide,
  StepNeedItem,
  StepSpec,
  UnpackChecklistItem,
  Vec3,
} from '../types/furniture';

const signs = [-1, 1] as const;
const zero: Vec3 = [0, 0, 0];
const quarter = Math.PI / 2;
const halfTurn = Math.PI;

// Core GLADOM dimensions (45 × 45 × 53 cm)
const trayRadius = 0.225; // Ø 45 cm
const trayHeight = 0.032;
const totalHeight = 0.530;
const tubeR = 0.008; // Ø 16 mm round steel tube
const legSpanR = 0.205;
const ringR = 0.197;
const lowerRingY = 0.138;
const topRingY = totalHeight - trayHeight - .007; // 0.498 m
const footHeight = 0.005;
const footCenterR = 0.132;
const baseTubeY = footHeight + tubeR; // 0.013 m

type ItemKey = 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
const catalogue: Record<ItemKey, { name: string; spec: string; icon: string }> = {
  A: { name: '顶层圆形托盘支承圈', spec: 'Ø 412 × 14 mm', icon: 'round-table' },
  B: { name: '交叉 U 形圆管桌腿架', spec: '410 × 485 × 16 mm', icon: 'leg' },
  C: { name: '下层圆形固定托圈', spec: 'Ø 406 × 13 mm', icon: 'washer' },
  D: { name: '内六角框架固定螺丝', spec: 'M6 × 14 mm', icon: 'screw' },
  E: { name: '底部防滑塑料脚套', spec: 'Ø 22 × 10 mm', icon: 'foot' },
  F: { name: '可拆卸卷边圆形托盘', spec: 'Ø 450 × 32 mm', icon: 'round-table' },
};

type Piece = { geometry: THREE.BufferGeometry; surface: StudioSurfaceKey | 'gladomGreen'; position?: Vec3; rotation?: Vec3 };
type Entry = { spec: PartSpec; build: (p: StudioMaterialPalette) => BuiltPartObject };
const entries: Entry[] = [];
const groups = new Map<ItemKey, PartSpec[]>();

function register(
  code: ItemKey,
  id: string,
  name: string,
  enName: string,
  category: PartSpec['category'],
  dimensions: string,
  material: string,
  stepIndex: number,
  assembledPos: Vec3,
  explodeOffset: Vec3,
  approachOffset: Vec3,
  unpackPos: Vec3,
  unpackRot: Vec3,
  make: (p: StudioMaterialPalette) => Piece[] | Pick<BuiltPartObject, 'group' | 'meshes' | 'edges'>,
  extra: Partial<PartSpec> = {},
): PartSpec {
  const info = catalogue[code];
  const spec: PartSpec = {
    id, name, enName, category, dimensions, material,
    partCode: code, specDetail: info.spec, iconKind: info.icon,
    stepIndex, assembledPos, assembledRot: extra.assembledRot ?? zero, explodeOffset, approachOffset,
    unpackPos, unpackRot, tip: '', disassembleTip: '', ...extra,
  };
  entries.push({
    spec,
    build(palette) {
      const output = make(palette);
      if (!Array.isArray(output)) return finalizeBuiltPart(id, output, false);
      const green = palette.matteCharcoal.clone();
      green.color.setHex(0x2f463a);
      green.roughness = 0.46;
      green.metalness = 0.36;
      const group = new THREE.Group();
      const meshes: THREE.Mesh[] = [];
      const edges: THREE.LineSegments[] = [];
      for (const { geometry, surface, position = zero, rotation } of output) {
        const mat = surface === 'gladomGreen' ? green.clone() : palette[surface].clone();
        const mesh = new THREE.Mesh(geometry, mat);
        mesh.position.set(...position);
        if (rotation) mesh.rotation.set(...rotation);
        mesh.castShadow = mesh.receiveShadow = true;
        const edge = new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 32), palette.edge.clone());
        edge.position.copy(mesh.position);
        edge.rotation.copy(mesh.rotation);
        group.add(mesh, edge);
        meshes.push(mesh);
        edges.push(edge);
      }
      green.dispose();
      return finalizeBuiltPart(id, { group, meshes, edges }, false);
    },
  });
  const list = groups.get(code) ?? [];
  list.push(spec);
  groups.set(code, list);
  return spec;
}

function buildRingPart(radius: number, tube: number, tabCount = 4): Piece[] {
  const ring = new THREE.TorusGeometry(radius, tube, 12, 48).rotateX(quarter);
  const pieces: Piece[] = [{ geometry: ring, surface: 'gladomGreen' }];
  for (let i = 0; i < tabCount; i++) {
    const angle = (i * Math.PI) / 2;
    const tab = new THREE.BoxGeometry(0.022, 0.004, 0.018);
    pieces.push({
      geometry: tab,
      surface: 'gladomGreen',
      position: [Math.cos(angle) * (radius - 0.01), -0.003, Math.sin(angle) * (radius - 0.01)],
      rotation: [0, -angle, 0],
    });
  }
  return pieces;
}

function buildUFrame(saddleRaise: number): Piece[] {
  const path = new THREE.CurvePath<THREE.Vector3>();
  const rBend = 0.044;
  const v = (x: number, y: number) => new THREE.Vector3(x, y, 0);
  let pt = v(-legSpanR, topRingY);
  const line = (next: THREE.Vector3) => { path.add(new THREE.LineCurve3(pt, next)); pt = next; };
  const bend = (ctrl: THREE.Vector3, next: THREE.Vector3) => {
    path.add(new THREE.QuadraticBezierCurve3(pt, ctrl, next));
    pt = next;
  };
  line(v(-legSpanR, baseTubeY + rBend));
  bend(v(-legSpanR, baseTubeY), v(-legSpanR + rBend, baseTubeY));
  if (saddleRaise > 0) {
    line(v(-0.042, baseTubeY));
    bend(v(-0.022, baseTubeY + saddleRaise), v(0, baseTubeY + saddleRaise));
    bend(v(0.022, baseTubeY + saddleRaise), v(0.042, baseTubeY));
  }
  line(v(legSpanR - rBend, baseTubeY));
  bend(v(legSpanR, baseTubeY), v(legSpanR, baseTubeY + rBend));
  line(v(legSpanR, topRingY));

  const tube = new THREE.TubeGeometry(path, 52, tubeR, 12, false);
  const capGeo = new THREE.CylinderGeometry(tubeR, tubeR, 0.004, 12);
  return [
    { geometry: tube, surface: 'gladomGreen' },
    { geometry: capGeo, surface: 'gladomGreen', position: [-legSpanR, topRingY, 0] },
    { geometry: capGeo.clone(), surface: 'gladomGreen', position: [legSpanR, topRingY, 0] },
  ];
}

// ---------------------------------------------------------------------------
// 1. Parts: Top Ring, 2 Crossed U-Frames, 4 Hex Screws, Lower Ring, 4 Feet, Tray
// ---------------------------------------------------------------------------

const topRing = register(
  'A', 'gladom-ring-top', '顶层圆形托盘支承圈', 'Top circular tray ring', 'frame',
  'Ø 412 × 14 mm', '深墨绿粉末涂层钢', 0,
  [0, topRingY, 0], [0, 0.08, 0], [0, -0.09, 0],
  [-0.36, 0.008, -0.26], [halfTurn, 0, 0],
  () => buildRingPart(ringR, 0.007),
);

const legFrames = ([
  { id: 'gladom-leg-frame-1', zh: '第一组 U 形圆管桌腿', en: 'Primary U-shaped leg frame', rotY: 0, raise: 0, ux: -0.36, uz: 0.08 },
  { id: 'gladom-leg-frame-2', zh: '第二组交叉 U 形圆管桌腿', en: 'Crossed U-shaped leg frame', rotY: quarter, raise: 0.017, ux: 0.16, uz: 0.08 },
]).map(({ id, zh, en, rotY, raise, ux, uz }, idx) =>
  register(
    'B', id, zh, en, 'leg', '410 × 485 × 16 mm', '深墨绿粉末涂层钢', 1,
    zero, [idx === 0 ? -0.14 : 0, -0.05, idx === 1 ? 0.14 : 0], [0, -0.11, 0],
    [ux, tubeR, uz], [quarter, 0, 0],
    () => buildUFrame(raise),
    { assembledRot: [0, rotY, 0], buildRotationSteps: idx === 0 ? 1 : 2, buildRotateAxis: 'y' },
  ),
);

const screwSites: Array<{ key: string; zh: string; en: string; x: number; z: number }> = [
  { key: 'left', zh: '左侧', en: 'Left', x: -(ringR - 0.01), z: 0 },
  { key: 'right', zh: '右侧', en: 'Right', x: ringR - 0.01, z: 0 },
  { key: 'front', zh: '前侧', en: 'Front', x: 0, z: ringR - 0.01 },
  { key: 'back', zh: '后侧', en: 'Back', x: 0, z: -(ringR - 0.01) },
];

const screws = screwSites.map(({ key, zh, en, x, z }, i) =>
  register(
    'D', `gladom-screw-${key}`, `${zh}内六角固定螺丝`, `${en} hex socket screw`, 'hardware',
    'M6 × 14 mm', '镀锌钢', 2,
    [x, topRingY - 0.006, z],
    [Math.sign(x) * 0.06, 0.05, Math.sign(z) * 0.06],
    [0, -0.065, 0],
    [-0.12 + i * 0.055, 0.006, 0.69], [quarter, 0, 0],
    (p) => createHexScrewGroup(0.014, p.steel, p.socket, p.edge, 0.0055),
    { ikeaCode: '#100001', screwAxis: 'y', trayGroup: 'gladom-screws' },
  ),
);

const lowerRing = register(
  'C', 'gladom-ring-lower', '下层圆形固定托圈', 'Lower circular brace ring', 'rail',
  'Ø 406 × 13 mm', '深墨绿粉末涂层钢', 3,
  [0, lowerRingY, 0], [0, -0.11, 0], [0, -0.10, 0],
  [0.16, 0.007, -0.26], [halfTurn, 0, 0],
  () => buildRingPart(ringR - 0.003, 0.0065),
);

const footSites: Array<{ key: string; zh: string; en: string; x: number; z: number; rotY: number }> = [
  { key: 'left', zh: '左', en: 'Left', x: -footCenterR, z: 0, rotY: 0 },
  { key: 'right', zh: '右', en: 'Right', x: footCenterR, z: 0, rotY: 0 },
  { key: 'front', zh: '前', en: 'Front', x: 0, z: footCenterR, rotY: quarter },
  { key: 'back', zh: '后', en: 'Back', x: 0, z: -footCenterR, rotY: quarter },
];

const feet = footSites.map(({ key, zh, en, x, z, rotY }, i) =>
  register(
    'E', `gladom-foot-${key}`, `${zh}侧防滑塑料脚套`, `${en} non-slip foot sleeve`, 'hardware',
    'Ø 22 × 10 mm', '防滑工程塑料', 4,
    [x, footHeight, z],
    [Math.sign(x) * 0.07, -0.07, Math.sign(z) * 0.07],
    [0, -0.055, 0],
    [0.16 + i * 0.055, 0.005, 0.69], zero,
    () => {
      const sleeve = new THREE.CylinderGeometry(0.011, 0.011, 0.022, 14, 1, false).rotateZ(quarter);
      const pad = new THREE.BoxGeometry(0.022, footHeight, 0.018);
      return [
        { geometry: sleeve, surface: 'rubber', position: [0, tubeR - 0.001, 0] },
        { geometry: pad, surface: 'rubber', position: [0, -footHeight / 2, 0] },
      ];
    },
    { assembledRot: [0, rotY, 0], ikeaCode: '#100854', trayGroup: 'gladom-feet' },
  ),
);

const tray = register(
  'F', 'gladom-tray', '可拆卸卷边圆形托盘', 'Removable rolled-edge circular tray', 'panel',
  'Ø 450 × 32 mm', '深墨绿烤漆冲压钢', 5,
  [0, topRingY + .007, 0], [0, 0.24, 0], [0, 0.14, 0],
  [0.64, 0.002, -0.26], zero,
  () => {
    const rOut = trayRadius;
    const rInner = rOut - 0.011;
    const wallT = 0.0022;
    const h = trayHeight;
    const trayProfile = [
      [0, 0],
      [rInner - 0.006, 0],
      [rInner, 0.003],
      [rOut - 0.005, h - 0.005],
      [rOut, h - 0.002],
      [rOut, h],
      [rOut - 0.0045, h],
      [rOut - 0.0065, h - 0.003],
      [rInner - 0.002, wallT + 0.003],
      [rInner - 0.008, wallT],
      [0, wallT],
    ].map(([r, y]) => new THREE.Vector2(r, y));
    return [{ geometry: new THREE.LatheGeometry(trayProfile, 96), surface: 'gladomGreen' }];
  },
);

// ---------------------------------------------------------------------------
// 2. Camera Framing, Prep Guide & 6-Step Manual
// ---------------------------------------------------------------------------

const parts = entries.map((e) => e.spec);
const list = (key: ItemKey) => groups.get(key)!;
const ids = (ps: PartSpec[]) => ps.map((p) => p.id);
const pose = (pos: Vec3, rot: Vec3 = zero): PartPose => ({ pos, rot });
const matrix = (p: PartPose) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...p.rot)).setPosition(...p.pos);

function boundsOf(p: PartSpec): Vec3 {
  switch (p.partCode) {
    case 'A': return [0.42, 0.015, 0.42];
    case 'B': return [0.42, topRingY, 0.03];
    case 'C': return [0.41, 0.014, 0.41];
    case 'F': return [0.45, trayHeight, 0.45];
    default: return [0.04, 0.04, 0.04];
  }
}

function frame(ps: PartSpec[], placement: (p: PartSpec) => PartPose, stagePose: PartPose, direction: Vec3) {
  const vertices: THREE.Vector3[] = [];
  for (const p of ps) {
    const dims = boundsOf(p), m = matrix(stagePose).multiply(matrix(placement(p)));
    for (const sx of signs) for (const sy of signs) for (const sz of signs) {
      vertices.push(new THREE.Vector3((sx * dims[0]) / 2, ((sy + (p.partCode === 'B' ? 1 : 0)) * dims[1]) / 2, (sz * dims[2]) / 2).applyMatrix4(m));
    }
  }
  const center = new THREE.Box3().setFromPoints(vertices).getCenter(new THREE.Vector3());
  const forward = new THREE.Vector3(...direction).normalize();
  const right = new THREE.Vector3(0, 1, 0).cross(forward).normalize(), up = forward.clone().cross(right);
  const aperture = Math.tan(THREE.MathUtils.degToRad(17.5)) * 0.80;
  let distance = 0;
  for (const v of vertices) {
    v.sub(center);
    distance = Math.max(distance, v.dot(forward) + Math.max(Math.abs(v.dot(up)), Math.abs(v.dot(right)) / 0.72) / aperture);
  }
  return {
    cameraPos: forward.multiplyScalar(distance).add(center).toArray() as Vec3,
    cameraTarget: center.toArray() as Vec3,
  };
}

const upright = pose(zero);
const faceDown = pose([0, topRingY + 0.008, 0], [halfTurn, 0, 0]);

const tools: PrepGuide['tools'] = [
  { id: 'allen', name: '4 mm 内六角扳手（随附）', iconKind: 'allen-key', required: true, workaround: '使用包装随附的 L 型 4 mm 内六角扳手即可；也可使用 4 mm 手动内六角螺丝刀，勿过力拧滑牙。' },
  { id: 'blanket', name: '铺地软垫 / 纸箱', iconKind: 'panel-wide', required: false, workaround: '将外包装纸箱摊平在地面，倒置放顶圈时可保护深墨绿烤漆面不被地板砂粒磨花。' },
];

const checklist: UnpackChecklistItem[] = (Object.keys(catalogue) as ItemKey[]).map((key) => {
  const members = list(key);
  return {
    id: key, code: key, name: catalogue[key].name, spec: catalogue[key].spec,
    qty: members.length, iconKind: members[0].iconKind!, partIds: ids(members),
    isHardware: members[0].category === 'hardware',
  };
});

const unpackView = frame(parts, (p) => pose(p.unpackPos!, p.unpackRot!), upright, [0.09, 2.55, 1.0]);
const prepGuide: PrepGuide = {
  tools, checklist,
  floorSpace: '1.4 × 1.2 米空地',
  people: '1 人即可轻松完成',
  notInBoxNote: '托盘仅可轻置落入顶圈供端取，搬动边桌时请扶稳金属框体而非只抓托盘卷边。',
  unpackCameraPos: unpackView.cameraPos,
  unpackCameraTarget: unpackView.cameraTarget,
  unpackCallouts: (Object.keys(catalogue) as ItemKey[]).map((code) => {
    const ps = list(code), pos = [...ps[0].unpackPos!] as Vec3;
    pos[1] += 0.032;
    return { id: code, text: ps.length > 1 ? `${code} ${ps.length}×` : code, pos, partIds: ids(ps) };
  }),
};

function need(ps: PartSpec[]): StepNeedItem[] {
  return checklist.flatMap((item) => {
    const matches = ps.filter((p) => item.partIds.includes(p.id));
    return matches.length ? [{
      iconKind: item.iconKind, code: item.code, name: item.name, spec: item.spec,
      qty: String(matches.length), highlightPartIds: ids(matches),
    }] : [];
  });
}

const tool = (idx: number): StepNeedItem => ({ iconKind: tools[idx].iconKind, name: tools[idx].name, qty: '1' });
const callout = (p: PartSpec, text: string, family: PartSpec[] = [p]) => ({ id: p.id, text, pos: p.assembledPos, partIds: ids(family) });

const steps: StepSpec[] = [];
type StepText = [string, string, string, string, string, string];
type StepExtra = Pick<StepSpec, 'usesAllenKey' | 'hardwareBadge' | 'loupe' | 'caution' | 'callouts'>;

function addStep(text: StepText, active: PartSpec[], needs: StepNeedItem[], remaining: number, stagePose: PartPose, cameraDir: Vec3, extra: StepExtra = {}) {
  const index = steps.length;
  const visible = parts.filter((p) => p.stepIndex <= index);
  const cam = frame(visible, (p) => pose(p.assembledPos, p.assembledRot), stagePose, cameraDir);
  steps.push({
    index, title: text[0], description: text[1], tip: text[2],
    disassembleTitle: text[3], disassembleDescription: text[4], disassembleTip: text[5],
    partIds: ids(active), stagePose, needItems: needs, estimatedMinutesLeft: remaining,
    hardwareSummary: needs.filter((n) => n.qty).map((n) => `${n.name} × ${n.qty}`).join(' · '),
    ...cam, ...extra,
  });
}

addStep([
  '倒置铺好顶层圆形支承圈', '将 A 顶层圆形支承圈螺丝孔耳朝上平放在铺好软垫的地面上。',
  '先垫好包装纸箱，保护深墨绿烤漆外沿不留划痕。', '收好顶层圆形支承圈',
  '取下腿架与托盘后，用软布包裹顶圈外沿收纳。', '避免硬物刮擦支承圈上沿。',
], [topRing], [...need([topRing]), tool(1)], 10, faceDown, [0.55, 0.72, 1.0], {
  caution: { icon: 'protect', text: '地面垫好纸箱或毛毯，防止深墨绿烤漆圈擦伤' },
  callouts: [callout(topRing, 'A')],
});

addStep([
  '交叉插入两组 U 形圆管桌腿架', '将两组 B 交叉 U 形圆管桌腿垂直对齐 A 顶圈四个孔位，底部弯管一上一下交错穿过中心。',
  '确认带拱桥避让的一组腿架叠在上方，四根立柱端部贴合顶圈螺孔耳。', '分离两组 U 形桌腿架',
  '退下螺丝与下托圈后，先提起上层拱桥腿架，再取下底层腿架。', '细圆管漆面较光滑，叠放时中间垫纸。',
], legFrames, need(legFrames), 8, faceDown, [0.58, 0.56, 1.0], {
  callouts: [callout(legFrames[0], 'B 2×', legFrames)],
});

addStep([
  '拧紧四颗内六角框架固定螺丝', '在顶圈四个接耳处旋入 D 内六角螺丝（#100001），先全数带入几牙，再交叉用 4 mm 内六角扳手拧紧。',
  '锁紧前轻晃四柱使其自然对齐；螺头贴平接耳即可停手，防止拧滑细管内螺纹。', '退下四颗内六角固定螺丝',
  '用 4 mm 内六角扳手逆时针交叉松开并退出四颗螺丝装袋。', '保留塑料垫片与螺丝同袋收纳。',
], screws, [...need(screws), tool(0)], 6, faceDown, [0.52, 0.62, 1.0], {
  usesAllenKey: true,
  callouts: [callout(screws[0], 'D 4×', screws)],
  hardwareBadge: { iconKind: 'screw', count: 4 },
  loupe: { kind: 'cam-bolt', anchorPos: screws[0].assembledPos, caption: '四颗 M6 螺丝交叉预紧后再一起收紧' },
});

addStep([
  '套合下层圆形固定托圈', '将 C 下层圆形托圈顺着四根竖立圆管平稳下压卡入定位高度，稳固整体圆筒结构。',
  '双手沿对角同时下压托圈，保持水平套入以免刮花管壁烤漆。', '拆下下层圆形固定托圈',
  '摘下脚套后，双手对称轻拍向上拔出下层固定托圈。', '避免单侧猛拉造成圆管变形。',
], [lowerRing], need([lowerRing]), 4, faceDown, [0.56, 0.52, 1.0], {
  callouts: [callout(lowerRing, 'C')],
});

addStep([
  '扣上四枚底部防滑塑料脚套', '在底部交叉圆管靠近四角的直段处，垂直扣入四枚 E 防滑塑料脚套（#100854），保护地板且增加阻尼。',
  '四枚脚套平底朝外齐平扣实，确保待会儿翻正后四点稳稳落地。', '摘下底部防滑脚套',
  '将边桌倒放在软垫上，捏住脚套边缘逐枚掰离圆管装袋。', '长期不用可保留脚套在圆管上。',
], feet, need(feet), 2, faceDown, [0.52, 0.72, 1.0], {
  hardwareBadge: { iconKind: 'foot', count: 4 },
  caution: { icon: 'align', text: '扣紧四枚脚套后再将桌架翻正落地' },
  callouts: [callout(feet[0], 'E 4×', feet)],
});

addStep([
  '翻正立起桌架，放上卷边圆形托盘', '将桌架稳稳翻正放置在平地上，双手托起 F 可拆卸卷边圆形托盘平稳落入顶圈。',
  '轻按托盘边缘确认平稳不晃；日常端茶点时可直接整盘提起使用。', '拿下圆形托盘并放倒桌架',
  '双手托起 F 托盘单独包好，再将桌架倒放在软垫上拆卸脚套与螺丝。', '托盘单独平放包装，避免重压变形。',
], [tray], need([tray]), 1, upright, [0.58, 0.42, 1.0], {
  callouts: [callout(tray, 'F')],
});

for (const p of parts) {
  p.tip = steps[p.stepIndex].tip;
  p.disassembleTip = steps[p.stepIndex].disassembleTip!;
}

// 11 tactile Build Tasks
const buildTasks: BuildTask[] = [];
function addTask(guideStepIndex: number, id: string, ps: PartSpec[], interaction: BuildInteractionKind, label: string, sublabel: string, hardwareHint?: string) {
  buildTasks.push({
    id, label, sublabel, partIds: ids(ps), primaryPartId: ps[0].id, guideStepIndex, interaction,
    needsAlignment: interaction === 'snap',
    ...(hardwareHint ? { hardwareHint } : {}),
  });
}

addTask(0, 'gladom-place-top-ring', [topRing], 'snap', '倒置放稳顶层圆形托圈', '螺丝接耳朝上落在铺好纸箱的地面');
addTask(1, 'gladom-fit-leg-1', [legFrames[0]], 'snap', '插入第一组 U 形圆管桌腿', '对齐顶圈左右两侧接耳孔位');
addTask(1, 'gladom-fit-leg-2', [legFrames[1]], 'snap', '交叉套入第二组 U 形桌腿', '拱桥避让段跨过第一组底部横管');
for (const [i, s] of screws.entries()) {
  addTask(2, `gladom-screw-${screwSites[i].key}`, [s], 'screw', `锁紧${screwSites[i].zh}内六角螺丝`, '长按用 4 mm 扳手将 M6 螺丝拧至贴平', '#100001 × 1');
}
addTask(3, 'gladom-fit-lower-ring', [lowerRing], 'tap-hammer', '轻拍套合下层圆形固定托圈', '双手水平下压稳固四根立柱间距');
addTask(4, 'gladom-fit-feet-lr', [feet[0], feet[1]], 'click-latch', '扣紧左右侧防滑塑料脚套', '平底朝上扣合在第一组圆管两端', '#100854 × 2');
addTask(4, 'gladom-fit-feet-fb', [feet[2], feet[3]], 'click-latch', '扣紧前后侧防滑塑料脚套并翻正', '完成脚套扣合后，桌架自动翻正落地', '#100854 × 2');
addTask(5, 'gladom-place-tray', [tray], 'snap', '落放可拆卸卷边圆形托盘', '将烤漆钢托盘平稳卡入顶圈承托面', 'F × 1');

const frontView = frame(parts, (p) => pose(p.assembledPos, p.assembledRot), upright, [0.58, 0.38, 1.0]);

export const gladomModel: FurnitureModelDefinition = {
  meta: {
    id: 'gladom',
    series: 'GLADOM',
    cnName: '格拉登 托盘桌',
    articleNumber: '503.378.20',
    subtitle: '深墨绿烤漆钢 · 可拆卸卷边圆形托盘',
    category: 'table',
    categoryLabel: '边桌',
    dimensions: '45 × 45 × 53 cm',
    materialSummary: '深墨绿粉末涂层钢 · 4 颗 M6 内六角螺丝 · 4 枚防滑脚套',
    difficulty: '轻松',
    estimatedMinutes: 10,
    partCount: parts.filter((p) => p.category !== 'hardware').length,
    hardwareCount: parts.filter((p) => p.category === 'hardware').length,
    tagline: '交叉 U 形细圆管框架配上下双圆圈，顶部卷边圆形托盘可整盘提起端送茶点。',
    swatchHex: '#2F463A',
    floorRingRadius: 0.42,
    defaultCameraPos: frontView.cameraPos,
    defaultCameraTarget: frontView.cameraTarget,
    heroCameraPos: [0.88, 0.72, 1.12],
    heroCameraTarget: [0, 0.26, 0],
    ikeaUrl: 'https://www.ikea.cn/cn/zh/p/gladom-ge-la-deng-tuo-pan-zhuo-shen-lv-se-50337820/',
  },
  parts,
  steps,
  buildTasks,
  prepGuide,
  buildParts() {
    const palette = createStudioMaterialPalette();
    return new Map(entries.map(({ spec, build }) => [spec.id, build(palette)]));
  },
};
