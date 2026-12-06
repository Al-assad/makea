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
  const target: Vec3 = upright ? [0, height / 2, 0] : [-height / 2, width / 2, 0];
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
    cameraPos: [target[0] + 0.64, target[1] + 0.64, target[2] + 0.83],
    stagePose: upright ? { pos: zero, rot: zero } : { pos: [0, width / 2, 0], rot: [0, 0, q] },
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

const prefix = 'ikea-80576319',
  height = 0.45,
  depth = 0.28,
  width = 0.37;
const paint = 0x303237,
  edgePaint = 0x292b30,
  blackSteel = 0x42454a,
  plastic = 0x222326;
const metalColors = new Set([blackSteel]);
const tube = 0.012,
  halfZ = 0.129,
  halfX = 0.175;
const baseY = 0.005,
  topY = 0.446,
  bend = 0.023;
const trayLevels = [0.13, 0.449],
  holeLevels = [0.118, 0.421];
/** Side walls are stamped from a U-shaped profile. The two connecting ribbons
 * follow the same bend radii and leave the square tube mouths open for plugs. */
function frameWall() {
  const outer = halfZ + tube / 2,
    inner = halfZ - tube / 2;
  const tangent = halfZ - bend,
    cy = topY - bend - tube / 2;
  const r = bend + tube / 2,
    ri = bend - tube / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-outer, baseY);
  shape.lineTo(-outer, cy);
  shape.absarc(-tangent, cy, r, Math.PI, q, true);
  shape.lineTo(tangent, cy + r);
  shape.absarc(tangent, cy, r, q, 0, true);
  shape.lineTo(outer, baseY);
  shape.lineTo(inner, baseY);
  shape.lineTo(inner, cy);
  shape.absarc(tangent, cy, ri, 0, q, false);
  shape.lineTo(-tangent, cy + ri);
  shape.absarc(-tangent, cy, ri, q, Math.PI, false);
  shape.lineTo(-inner, baseY);
  shape.closePath();
  for (const z of signs)
    for (const y of holeLevels) {
      const hole = new THREE.Path();
      hole.absarc(z * halfZ, y, 0.0031, 0, 2 * Math.PI, false);
      shape.holes.push(hole);
    }
  return new THREE.ExtrudeGeometry(shape, { depth: 0.0011, bevelEnabled: false, curveSegments: 12 })
    .translate(0, -topY / 2, -0.00055)
    .rotateY(q);
}
function frameRibbon(offset: number) {
  const tangent = halfZ - bend,
    cy = topY - bend - tube / 2,
    r = bend + offset;
  const path: [number, number][] = [[-halfZ - offset, baseY]];
  for (let j = 0; j <= 12; j++) {
    const a = Math.PI - (q * j) / 12;
    path.push([-tangent + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  for (let j = 0; j <= 12; j++) {
    const a = q - (q * j) / 12;
    path.push([tangent + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  path.push([halfZ + offset, baseY]);
  const points: number[] = [],
    indices: number[] = [];
  path.forEach(([z, y], i) => {
    for (const x of signs) points.push(x * (tube / 2 - 0.0011), y - topY / 2, -z);
    if (i) {
      const k = i * 2;
      if (offset < 0) indices.push(k - 2, k, k - 1, k, k + 1, k - 1);
      else indices.push(k - 2, k - 1, k, k, k - 1, k + 1);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}
const frames = signs.map((s) =>
  part(
    'A',
    'frame-' + s,
    '折弯方管侧框',
    'frame',
    'panel-tall',
    [tube, topY - baseY, halfZ * 2 + tube],
    [s * halfX, topY / 2, 0],
    [s * 0.19, 0, 0],
    [
      ...signs.flatMap((k) => [
        { geo: frameWall, color: paint, pos: [k * (tube / 2 - 0.00055), 0, 0] as Vec3, rot: zero },
        { geo: () => frameRibbon((k * tube) / 2), color: paint, pos: zero, rot: zero },
      ]),
    ],
    '黑色粉末涂层钢管',
  ),
);
const feet = signs.map((s) =>
  signs.map((f) => footPlug('plug-' + s + '-' + f, s * halfX, f * halfZ, tube, [s * 0.16, -0.1, f * 0.07])),
);
function rimPath(w: number, d: number, r: number) {
  const x = w / 2 - r,
    z = d / 2 - r,
    path = new THREE.CurvePath<THREE.Vector3>();
  const pts: THREE.Vector3[] = [];
  for (let corner = 0; corner < 4; corner++) {
    const cx = [x, -x, -x, x][corner],
      cz = [z, z, -z, -z][corner];
    for (let i = 0; i <= 8; i++) {
      const a = (corner + i / 8) * q;
      pts.push(new THREE.Vector3(cx + r * Math.cos(a), 0, cz + r * Math.sin(a)));
    }
  }
  for (let i = 0; i < pts.length; i++) path.add(new THREE.LineCurve3(pts[i], pts[(i + 1) % pts.length]));
  return path;
}
function roundedPlate(w: number, d: number, r: number) {
  const shape = new THREE.Shape(),
    x = w / 2 - r,
    z = d / 2 - r;
  shape.absarc(x, z, r, 0, q, false);
  shape.absarc(-x, z, r, q, Math.PI, false);
  shape.absarc(-x, -z, r, Math.PI, 3 * q, false);
  shape.absarc(x, -z, r, 3 * q, 2 * Math.PI, false);
  shape.closePath();
  return new THREE.ExtrudeGeometry(shape, { depth: 0.0014, bevelEnabled: false, curveSegments: 10 })
    .translate(0, 0, -0.0007)
    .rotateX(-q);
}
function trayFlange(skirt: number, holeDrop: number) {
  const z = (depth - 0.01) / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-z, 0);
  shape.lineTo(z, 0);
  shape.lineTo(z, -skirt);
  shape.lineTo(-z, -skirt);
  shape.closePath();
  for (const s of signs) {
    const hole = new THREE.Path();
    hole.absarc(s * halfZ, -holeDrop, 0.0031, 0, Math.PI * 2, false);
    shape.holes.push(hole);
  }
  return new THREE.ExtrudeGeometry(shape, { depth: 0.0016, bevelEnabled: false, curveSegments: 10 })
    .translate(0, 0, -0.0008)
    .rotateY(q);
}
const trayWidth = halfX * 2 - tube;
const trays = trayLevels.map((y, i) => {
  const skirt = i ? 0.032 : 0.017;
  return part(
    i ? 'D' : 'C',
    i ? 'top' : 'lower',
    i ? '圆角卷边桌面' : '圆角下层托盘',
    'panel',
    'panel-wide',
    [trayWidth, skirt, depth],
    [0, y, 0],
    [0, i ? 0.19 : -0.09, i ? 0.08 : 0.16],
    [
      { geo: () => roundedPlate(trayWidth - 0.0032, depth - 0.002, 0.012), color: paint, pos: zero, rot: zero },
      {
        geo: () =>
          new THREE.TubeGeometry(rimPath(trayWidth - 0.003, depth - 0.005, 0.0105), 256, 0.00145, 8, true),
        color: blackSteel,
        pos: [0, -0.0011, 0],
        rot: zero,
      },
      ...signs.flatMap((s) => [
        box(trayWidth - 0.022, 0.012, 0.0014, edgePaint, [0, -0.006, s * (depth / 2 - 0.0025)]),
        {
          geo: () => trayFlange(skirt, y - holeLevels[i]),
          color: edgePaint,
          pos: [s * (trayWidth / 2 - 0.0008), 0, 0] as Vec3,
          rot: zero,
        },
        box(trayWidth - 0.014, 0.008, 0.008, blackSteel, [0, -0.0048, s * 0.076]),
        box(0.006, 0.0016, depth - 0.021, blackSteel, [s * (trayWidth / 2 - 0.0046), -skirt, 0]),
      ]),
    ],
    '黑色粉末涂层钢板',
  );
});
trays[0].unpackPos![1] = 0.02;
trays[1].unpackPos![1] = 0.035;
const bolts = holeLevels.map((y, i) =>
  signs.map((s) =>
    signs.map((f) =>
      fastener(
        'E',
        'bolt-' + i + '-' + s + '-' + f,
        '黑色圆头内六角螺栓',
        s,
        [s * (halfX + tube / 2), y, f * halfZ],
        blackSteel,
        [s * (0.23 + i * 0.025), i ? 0.07 : -0.03, f * 0.1],
      ),
    ),
  ),
);
step(
  '铺放左侧框',
  '在软垫上放平左侧框，弯位朝桌顶，两个脚管口朝桌底。',
  '将左侧框单独放回软垫。',
  'snap',
  [frames[0]],
  false,
  { icon: 'protect', text: '桌框下面垫一层纸板，保护黑色涂层。' },
);
step(
  '压入左侧脚塞',
  '把两只脚塞的窄端压入左框管口。',
  '沿管口方向拔下两只左侧脚塞。',
  'click-latch',
  feet[0],
  false,
);
step(
  '定位下层托盘',
  '加强筋朝桌底，将托盘短边贴住左框下层孔。',
  '扶住托盘，从左框下层退出。',
  'snap',
  [trays[0]],
  false,
);
step(
  '接合左下两个孔位',
  '从左框外侧穿入两颗圆头螺栓，先拧至螺纹咬合。',
  '扶住下层托盘，旋出左下两颗螺栓。',
  'screw',
  bolts[0][0],
  false,
  undefined,
  'cam-bolt',
);
step(
  '对准上层桌面',
  '让卷边朝桌底，将前后连接孔对准左框上端。',
  '托住桌面并与左框分开。',
  'snap',
  [trays[1]],
  false,
);
step(
  '接合左上两个孔位',
  '两颗短栓从框外旋入，留出调整余量。',
  '托住桌面，旋出左上两颗螺栓。',
  'screw',
  bolts[1][0],
  false,
);
step(
  '合上右侧框',
  '将右框放到两层托盘上方，同时对齐四个安装孔。',
  '托住两个托盘并提起右框。',
  'snap',
  [frames[1]],
  false,
);
step(
  '压入右侧脚塞',
  '将右框两只脚塞压到底，检查四个脚垫方向一致。',
  '沿管口方向拔下两只右侧脚塞。',
  'click-latch',
  feet[1],
  false,
);
step(
  '锁好右侧下层',
  '先将两颗右下螺栓穿过侧框，轻拧到下层托盘。',
  '扶住右框，旋出右下两颗螺栓。',
  'screw',
  bolts[0][1],
  false,
);
step(
  '扶正桌身并锁紧四角',
  '托住桌面扶正桌身，装入右上两颗螺栓，再交替紧固两层其余螺栓。',
  '扶住桌身，松开右上螺栓并重新侧放。',
  'screw',
  bolts[1][1],
  true,
  { icon: 'align', text: '在平地上确认四脚均触地，再完成最后紧固。' },
  'cam-bolt',
);
export const knarrevikModel: FurnitureModelDefinition = {
  meta: {
    id: prefix,
    series: 'KNARREVIK',
    cnName: '科纳列维克 床头桌',
    articleNumber: '805.763.19',
    category: 'table',
    categoryLabel: '床头桌',
    dimensions: '37 × 28 × 45 cm',
    subtitle: '黑钢卷边双层桌',
    materialSummary: '粉末涂层钢、内六角螺栓与塑料脚塞',
    difficulty: '轻松',
    estimatedMinutes: 15,
    partCount: parts.filter((p) => p.category !== 'hardware').length,
    hardwareCount: parts.filter((p) => p.category === 'hardware').length,
    tagline: '两道连续弯折的黑钢侧框勾出轮廓，圆角桌面下留出一层随手收纳。',
    swatchHex: '#303237',
    floorRingRadius: 0.38,
    defaultCameraPos: [0.64, 0.58, 0.91],
    defaultCameraTarget: [0, height / 2, 0],
    heroCameraPos: [0.53, 0.51, 0.83],
    heroCameraTarget: [0, height / 2, 0],
  },
  parts,
  steps,
  buildTasks,
  prepGuide: {
    floorSpace: '预留约 2.6 × 1.4 m 平整地面，铺开包装纸板。',
    people: '一人可装配，翻转时托住桌面与侧框。',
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
    unpackCameraPos: [0, 3.4, (cursorZ + rowDepth - 0.95) / 2 + 1.1],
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
            new THREE.LineBasicMaterial({ color: 0x202124, transparent: true, opacity: 0.24 }),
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
