import { createRoundedRectShape } from '../three/materials';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { stoolAssembly, zero, cylinder, annulus, socketScrew, type Surface } from './kyrre';
import type { BuildInteractionKind, FurnitureModelDefinition, PartSpec, StepSpec, Vec3 } from '../types/furniture';

const id = 'ikea-30397315', height = 0.78, width = 0.52, depth = 0.18;
type Finish = Surface[1];
const signs = [-1, 1] as const, q = Math.PI / 2;
const kit = stoolAssembly(id, height);
function box(w: number, h: number, d: number, material: Finish, pos: Vec3 = zero, r = .001): Surface {
  return [new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 4, h / 4, d / 4)).translate(...pos), material];
}
let rowX = -1.05, rowZ = -.80, rowDepth = 0;
function part(code: string, key: string, name: string, category: PartSpec['category'], icon: string, size: Vec3, material: string,
  pos: Vec3, explode: Vec3, make: Parameters<typeof kit.piece>[12], unpackSize: Vec3 = size) {
  const [w, h, d] = unpackSize;
  const rot: Vec3 = h <= w && h <= d ? zero : w <= d ? [0, 0, q] : [q, 0, 0];
  const sw = rot[2] ? h : w, sd = rot[0] ? h : d;
  if (rowX + sw > 1.05) { rowX = -1.05; rowZ += rowDepth + .05; rowDepth = 0; }
  const unpack: Vec3 = [rowX + sw / 2, Math.min(...unpackSize) / 2 + .004, rowZ + sd / 2];
  rowX += sw + .05; rowDepth = Math.max(rowDepth, sd);
  return kit.piece(key, code, name, category, size.map(n => Math.round(n * 1000)).join(' × ') + ' mm', material, icon, pos, zero, explode, unpack, rot, make);
}
function stage(title: string, how: string, undo: string, ps: PartSpec[], kind: BuildInteractionKind, tip: string,
  loupe: NonNullable<StepSpec['loupe']>['kind'], upright: boolean, caution: NonNullable<StepSpec['caution']>['icon'] = 'align') {
  const first = ps[0], point = first.assembledPos;
  const hardware = ps.filter(p => p.category === 'hardware'), focus = hardware[0] ?? first;
  const target: Vec3 = upright ? [0, height * .50, 0] : [0, depth / 2, -height * .50];
  const dist = Math.max(height, width) * 1.45;
  const index = kit.step(title, how, undo, tip, ps, false, {
    stagePose: upright ? { pos: zero, rot: zero } : { pos: [0, depth / 2, 0], rot: [-q, 0, 0] },
    cameraPos: [target[0] + dist * .80, target[1] + dist * .68, target[2] + dist], cameraTarget: target,
    hardwareBadge: { iconKind: focus.iconKind!, count: ps.filter(p => p.partCode === focus.partCode).length, label: focus.name },
    loupe: { kind: loupe, anchorPos: point, caption: tip }, caution: { icon: caution, text: tip }
  });
  kit.task(index, title, ps, kind); return index;
}

const black: Finish = [0x323334], lip: Finish = [0x3e4041], inside: Finish = [0x474849], nylon: Finish = [0x8b8982];
const unit = .39, w = .52, d = .18, backZ = -.085, hingeZ = .055, baseY = .002;
const tiers = [0, 1] as const;
const axisY = (i: number) => baseY + i * unit + .049;
const wallY = (i: number) => baseY + i * unit + .317;
const screwXs = [-.184, .184];
function eyeHole(x: number, y: number) {
  // Slot narrows above the entry hole so the cabinet drops onto the screw shank.
  const shape = new THREE.Path();
  shape.moveTo(x - .003, y + .005); shape.lineTo(x - .003, y + .0003);
  shape.absarc(x, y - .005, .006, -Math.PI * 1.33, Math.PI * .33, false);
  shape.lineTo(x + .003, y + .005); shape.quadraticCurveTo(x + .003, y + .009, x, y + .009);
  shape.quadraticCurveTo(x - .003, y + .009, x - .003, y + .005); shape.closePath(); return shape;
}
function wallPlate(w: number, h: number, t: number, y: number) {
  const shape = createRoundedRectShape(w, h, .006);
  for (const x of screwXs) shape.holes.push(eyeHole(x, y));
  return new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false, curveSegments: 12 }).translate(0, 0, -t / 2);
}
// Sweep the lip, sloped rim and recessed floor over matching rounded rectangles.
function topDish(): THREE.BufferGeometry {
  const loops = [[.520, .180, .012, .007], [.520, .180, .012, .014], [.515, .175, .011, .017],
  [.491, .151, .012, .017], [.475, .137, .013, .0075], [.470, .132, .014, .0068]];
  const xyz: number[] = [], faces: number[] = [];
  const count = 36;
  loops.forEach(([ww, dd, r, y], k) => {
    for (let c = 0;c < 4;c++)for (let n = 0;n < 9;n++) {
      const theta = (c + n / 8) * q, x = [1, -1, -1, 1][c] * (ww / 2 - r) + r * Math.cos(theta),
        z = [1, 1, -1, -1][c] * (dd / 2 - r) + r * Math.sin(theta);
      xyz.push(x, y, z);
    }
    if (k) {
      for (let n = 0;n < count;n++) {
        const a = (k - 1) * count + n, b = (k - 1) * count + (n + 1) % count;
        faces.push(a, a + count, b, b, a + count, b + count);
      }
    }
  });
  const end = xyz.length / 3; xyz.push(0, .0068, 0);
  const last = (loops.length - 1) * count;
  for (let n = 0;n < count;n++)faces.push(end, last + (n + 1) % count, last + n);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3)); g.setIndex(faces); g.computeVertexNormals(); return g;
}
const shells = tiers.map(i => part('A', 'case-' + i, '一体模压柜壳与凹槽顶面', 'frame', 'panel-wide', [w, unit, d], '着色聚丙烯',
  [0, baseY + (i + .5) * unit, 0], [0, i ? .26 : -.11, -.19], () => {
    const h = unit / 2, g: Surface[] = [
      [wallPlate(.505, .370, .004, .317 - h).translate(0, 0, backZ), black],
      [topDish().translate(0, h - .017, 0), lip], box(.505, .006, .164, black, [0, -h + .004, -.001]),
    ];
    for (const s of signs) {
      g.push(box(.005, .374, .169, black, [s * .256, -.003, 0], .002),
        box(.009, .365, .006, lip, [s * .253, -.002, .083]),
        box(.013, .006, .144, inside, [s * .249, -h + .009, 0]));
      for (const z of [-.056, -.018, .023]) g.push(box(.003, .28, .004, inside, [s * .252, -.008, z]));
    }
    for (const x of [-.145, 0, .145]) g.push(box(.011, .315, .004, inside, [x, -.006, -.081]));
    return g;
  }));
const pins = tiers.map(i => signs.map(s => part('B', 'bushing-' + i + '-' + s, '翻斗带肩轴套', 'hardware', 'shelf-pin', [.019, .019, .019], '聚甲醛',
  [s * .249, axisY(i), hingeZ], [s * .12, i * .09, .093], () => [
    [annulus(.009, .0047, .003).rotateZ(q), inside], [annulus(.0067, .0047, .012).rotateZ(q).translate(-s * .004, 0, 0), lip],
  ])));
function cheek(): THREE.Shape {
  const s = new THREE.Shape(); s.moveTo(.016, -.023); s.lineTo(-.120, -.018);
  s.quadraticCurveTo(-.140, .086, -.087, .218); s.quadraticCurveTo(-.061, .266, -.015, .284);
  s.lineTo(.015, .292); s.closePath(); s.holes.push(new THREE.Path().absarc(0, 0, .0065, 0, Math.PI * 2, true));
  const hole = new THREE.Path(); hole.moveTo(-.022, .060); hole.lineTo(-.085, .047);
  hole.quadraticCurveTo(-.080, .160, -.030, .204); hole.closePath(); s.holes.push(hole); return s;
}
// The recessed handhold blends continuously into the convex face.
function doorFace() {
  const nx = 44, ny = 14, verts: number[] = [], ids: number[] = [];
  for (let k = 0;k < 2;k++)for (let j = 0;j <= ny;j++)for (let i = 0;i <= nx;i++) {
    const u = i / nx, v = j / ny, x = (u - .5) * .497;
    const hand = Math.pow(Math.max(0, 1 - (x / .132) ** 2), 2);
    const y = -.181 + v * (.363 - .023 * hand);
    const z = .002 + .0055 * Math.sin(Math.PI * v) - .016 * hand * v ** 7 - .003 * k;
    verts.push(x, y, z);
    if (i && j) {
      const b = verts.length / 3 - 1, a = b - nx - 2;
      if (!k) ids.push(a, a + 1, b, a, b, b - 1); else ids.push(a, b, a + 1, a, b - 1, b);
    }
  }
  const stride = (nx + 1) * (ny + 1);
  function close(a: number, b: number) { ids.push(a, a + stride, b, b, a + stride, b + stride); }
  for (let i = 0;i < nx;i++) { close(i, i + 1); close(ny * (nx + 1) + i + 1, ny * (nx + 1) + i); }
  for (let j = 0;j < ny;j++) { close((j + 1) * (nx + 1), j * (nx + 1)); close(j * (nx + 1) + nx, (j + 1) * (nx + 1) + nx); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3)); geo.setIndex(ids); geo.computeVertexNormals(); return geo;
}
const buckets = tiers.map(i => part('C', 'tilt-bin-' + i, '弧面倾翻鞋斗', 'panel', 'panel-wide', [.502, .364, .157], '着色聚丙烯',
  [0, baseY + (i + .5) * unit, .080], [0, i * .13, .24 + i * .065], () => {
    const pivot = .049 - unit / 2, z = hingeZ - .080;
    const objects: Surface[] = [[doorFace(), black], box(.478, .005, .126, inside, [0, pivot - .018, z - .047]),
    box(.476, .171, .004, inside, [0, pivot + .067, z - .111])];
    for (const s of signs) {
      const side = new THREE.ExtrudeGeometry(cheek(), { depth: .004, bevelEnabled: false, curveSegments: 16 }).translate(0, 0, -.002)
        .rotateY(-q).translate(s * .240, pivot, z);
      objects.push([side, inside], [cylinder(.0044, .018, 20).rotateZ(q).translate(s * .246, pivot, z), lip]);
    }
    return objects;
  }));
for (const bin of buckets) bin.unpackPos![1] = .073;
const plugs = tiers.map(i => screwXs.map((x, j) => part('D', 'wall-plug-' + i + '-' + j, '墙体膨胀塞', 'hardware', 'dowel', [.009, .009, .036], '尼龙',
  [x, wallY(i), -.105], [Math.sign(x) * .10, i * .10, -.16], () => [
    [cylinder(.004, .036, 20).rotateX(q), nylon], ...[-.011, -.005, .001, .007, .013].map(z => [cylinder(.0048, .0017, 16).rotateX(q).translate(0, 0, z), nylon] as Surface),
  ])));
const screws = tiers.map(i => screwXs.map((x, j) => {
  const p = part('E', 'wall-screw-' + i + '-' + j, '墙面挂钉', 'hardware', 'screw', [.012, .012, .040], '镀锌钢',
    [x, wallY(i), -.081], [Math.sign(x) * .14, .04 + i * .1, -.14], id => socketScrew(id, .037));
  p.assembledRot = [-q, 0, 0]; p.unpackRot = [q, 0, 0]; p.unpackPos![1] = .009; p.screwAxis = 'z'; return p;
}));
const tiltStages: number[] = [];
for (const i of tiers) {
  const label = i ? '上柜' : '下柜';
  stage('定位' + label + '墙孔', '按柜背两个挂孔的间距标记同一水平线，装入与墙材匹配的锚固件。', '移走柜壳后再处理墙内锚固件。', plugs[i], 'tap-hammer',
    '先辨明墙体与暗埋管线，再选择锚固方式。', 'wall-bracket', true, 'wall');
  stage('旋入' + label + '挂钉', '将两颗挂钉旋入锚固点，留出供钥匙孔滑入的头部间隙。', '托住柜壳、解除挂接后再退钉。', screws[i], 'screw',
    '两颗钉头的伸出量须一致。', 'wall-bracket', true);
  stage('挂接' + label + '柜壳', i ? '将上柜对齐下柜顶缘，两挂孔套过钉头后向下落位。' : '让背板挂孔的大端套过钉头，再将柜壳向下滑到底。',
    '托住底边向上提起，再移离墙面。', [shells[i]], 'slide-track',
    '检查两个窄槽均卡在钉杆上。', 'wall-bracket', true, 'wall');
  stage('扣入' + label + '轴套', '在柜壳内壁靠近底部的位置压入两侧轴套。', '从侧壁退出两只轴套。', pins[i], 'click-latch',
    '带肩面朝向鞋斗，左右孔心等高。', 'shelf-pin', true);
  const tiltStep = stage('挂装' + label + '鞋斗', '略向前倾，将两根短轴压入轴套，轻合后再试开。', '托住斗底向前倾，从两侧轴套松脱。', [buckets[i]], 'click-latch',
    '一手托住鞋斗，手指避开两侧转动间隙。', 'shelf-pin', true, 'protect');
  tiltStages.push(tiltStep);
}

export const tronesModel: FurnitureModelDefinition = kit.finish({
  id, series: 'TRONES', cnName: '强尼思 鞋柜/储藏', articleNumber: '303.973.15', category: 'storage', categoryLabel: '储物',
  dimensions: '52 × 18 × 39 cm', subtitle: '双只叠装壁挂鞋柜', materialSummary: '模压聚丙烯、轴套与墙面紧固件', difficulty: '适中', estimatedMinutes: 35,
  tagline: '两只柜壳分别挂墙，向前轻拉弧面鞋斗，即可打开薄柜收纳空间。', swatchHex: '#323334', floorRingRadius: Math.hypot(width, depth) / 2 + .12,
  defaultCameraPos: [height * .95, height * .72, height * 1.65], defaultCameraTarget: [0, height / 2, 0],
  heroCameraPos: [height * .75, height * .66, height * 1.57], heroCameraTarget: [0, height / 2, 0],
});
// During hanging, the bin is tilted about its side pins. In the assembled view both bins close flush.
for (const i of tiers) {
  const stage = tronesModel.steps[tiltStages[i]], bin = buckets[i], angle = .37;
  const hinge = new THREE.Vector3(0, axisY(i), hingeZ);
  const pos = new THREE.Vector3(...bin.assembledPos).sub(hinge).applyAxisAngle(new THREE.Vector3(1, 0, 0), angle).add(hinge);
  stage.partOverrides = { [bin.id]: { pos: pos.toArray(), rot: [angle, 0, 0] } };
  stage.callouts![0].pos = pos.toArray();
  stage.loupe!.anchorPos = [.246, axisY(i), hingeZ];
}
const prep = tronesModel.prepGuide!;
prep.floorSpace = '约 2.4 × 2.8 m 的平整地面'; prep.people = '建议两人配合定位挂墙';
prep.unpackCameraTarget = [0, 0, (rowZ + rowDepth - .80) / 2];
prep.unpackCameraPos = [0, Math.max(3.6, (rowZ + rowDepth + .80) * 1.5), prep.unpackCameraTarget[2] + 1.15];
prep.tools = [{ id: 'level', name: '水平尺', iconKind: 'spirit-level', required: true, workaround: '可用激光水平仪对齐两挂孔。' },
{ id: 'drill', name: '适配墙材的钻具', iconKind: 'screwdriver', required: true, workaround: '若已有合适的锚固点，可直接使用匹配的手动起子。' }];
prep.notInBoxNote = '墙钉和锚固件按实际墙体选配；演示使用实心墙膨胀塞。标称尺寸为单只柜体。';
