import { createRoundedRectShape } from '../three/materials';
import { createPanelGeometry, rectangularOutline, type PanelBore } from './panelGeometry';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { stoolAssembly, zero, cylinder, annulus, socketScrew, type Surface } from './kyrre';
import type { BuildInteractionKind, FurnitureModelDefinition, PartSpec, StepSpec, Vec3 } from '../types/furniture';

const id = 'ikea-90530222', height = 1.35, width = 0.49, depth = 0.28;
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


const white: Finish = [0xf1f0ea], edge: Finish = [0xe2e0d7], liner: Finish = [0xd9d9d2], steel: Finish = [0xa7adac, true];
const board = '白色饰面板材', metal = '镀锌钢';
function blind(mouth: Vec3, axis: PanelBore['axis'], side: PanelBore['side'], r: number, reach: number): PanelBore {
  return { mouth, axis, side, profile: [[0, r], [reach, r], [reach, 0]] };
}
function boardMesh(size: Vec3, holes: PanelBore[], finish: Finish = white): Surface {
  return [createPanelGeometry(rectangularOutline(size[0], size[2]), size[1], holes), finish];
}
function wallAngle(x: number, y: number, z: number) {
  return part('H', 'wall-clip-' + Math.sign(x), '防倾倒上墙角码', 'hardware', 'wall-bracket', [.032, .038, .041], metal,
    [x, y, z], [Math.sign(x) * .11, .14, -.17], () => {
      const wing = createRoundedRectShape(.032, .037, .003);
      wing.holes.push(new THREE.Path().absarc(0, .003, .004, 0, 2 * Math.PI, true));
      const g = () => new THREE.ExtrudeGeometry(wing, { depth: .0018, bevelEnabled: false });
      return [[g().translate(0, 0, -.019), steel], [g().rotateX(q).translate(0, .016, 0), steel]];
    });
}
function screw(code: string, key: string, name: string, axis: 'x' | 'y', face: number, pos: Vec3, out: Vec3, len: number) {
  const p = part(code, key, name, 'hardware', 'screw', [.012, len, .012], metal, pos, out, id => socketScrew(id, len));
  p.assembledRot = axis === 'x' ? [0, 0, face * q] : [face > 0 ? Math.PI : 0, 0, 0]; p.screwAxis = axis;
  p.unpackRot = [q, 0, 0]; p.unpackPos![1] = .009; return p;
}

const t = .018, sideX = width / 2 - t / 2 - .002, inner = sideX - t / 2;
const topY = height - .010, bodyTop = height - .020, bodyBottom = 0;
const sideH = bodyTop - bodyBottom, sideCenter = (bodyTop + bodyBottom) / 2, sideDepth = depth - .018;
const floorY = .049, pitch = (bodyTop - floorY - .009) / 3, faceH = pitch - .006;
const faceZ = depth / 2 - .010, pivotZ = faceZ - .046, bins = [0, 1, 2] as const;
const binY = (i: number) => floorY + .009 + (i + .5) * pitch;
const pivotY = (i: number) => binY(i) - faceH / 2 + .043;
const rearZ = -depth / 2 + .020, railYs = [floorY + .035, bodyTop - .035];
const sides = signs.map(s => {
  const side = s === 1 ? -1 : 1, holes: PanelBore[] = [];
  for (const i of bins) holes.push(blind([side * t / 2, pivotY(i) - sideCenter, pivotZ + .007], 'x', side, .0062, .012));
  for (const y of railYs) {
    holes.push(blind([side * t / 2, y - sideCenter - .014, rearZ + .007], 'x', side, .0041, .012));
    holes.push(blind([side * t / 2, y - sideCenter + .014, rearZ + .007], 'x', side, .003, .014));
    holes.push(blind([s * t / 2, y - sideCenter + .014, rearZ + .007], 'x', s, .006, .004));
  }
  for (const f of signs) holes.push(blind([0, sideH / 2, f * .082 + .007], 'y', 1, .0031, .017));
  const size: Vec3 = [t, sideH, sideDepth];
  return part('A', 'side-' + s, '落地侧板', 'panel', 'panel-tall', size, board, [s * sideX, sideCenter, -.007], [s * .24, .02, 0],
    () => [boardMesh(size, holes)]);
});
const top = part('B', 'top', '外挑顶板', 'panel', 'panel-wide', [width, .020, depth], board, [0, topY, 0], [0, .20, 0],
  () => {
    const holes: PanelBore[] = signs.flatMap(s => signs.flatMap(f => {
      const x = s * sideX, z = f * .082;
      return [{ mouth: [x, .010, z] as Vec3, axis: 'y' as const, side: 1 as const, profile: [[0, .0064], [.0039, .0064], [.0039, .0032], [.020, .0032]] as PanelBore['profile'] },
      { mouth: [x, -.010, z] as Vec3, axis: 'y' as const, side: -1 as const, profile: [[0, .0032]] as PanelBore['profile'] }];
    }));
    return [boardMesh([width, .020, depth], holes)];
  });
const rearRails = railYs.map((y, i) => part('C', 'back-rail-' + i, '后背固定拉条', 'rail', 'rail-label', [inner * 2, .066, .018], board,
  [0, y, rearZ], [0, i ? .13 : -.10, -.16], () => {
    const holes = signs.flatMap(s => [blind([s * inner, -.014, 0], 'x', s, .0042, .016), blind([s * inner, .014, 0], 'x', s, .003, .021)]);
    return [boardMesh([inner * 2, .066, .018], holes, edge)];
  }));
const dowels = signs.flatMap(s => railYs.map((y, i) => part('D', 'dowel-' + s + '-' + i, '定位木销', 'hardware', 'dowel', [.028, .008, .008], '榉木',
  [s * inner, y - .014, rearZ], [s * .13, .035, -.11], () => [
    [cylinder(.004, .028, 24).rotateZ(q), [0xc19d76]], ...[-.009, 0, .009].map(x => [cylinder(.0041, .001, 24).rotateZ(q).translate(x, 0, 0), [0xb39068]] as Surface)
  ])));
const joints = signs.flatMap(s => railYs.map((y, i) => screw('E', 'frame-screw-' + s + '-' + i, '柜框连接螺栓', 'x', s,
  [s * (sideX + t / 2 - .002), y + .014, rearZ], [s * .19, .055, -.09], .034)));
const lidScrews = signs.flatMap(s => signs.map(f => screw('F', 'lid-screw-' + s + '-' + f, '顶板固定螺丝', 'y', 1,
  [s * sideX, height - .0025, f * .082], [s * .08, .15, f * .08], .030)));

const bottom = part('O', 'floor', '底部固定横板', 'panel', 'panel-wide', [inner * 2, .016, sideDepth], board,
  [0, floorY - .008, -.007], [0, -.13, .08], () => [box(inner * 2, .016, sideDepth, white)]);
const plinth = part('P', 'plinth', '内缩踢脚板', 'panel', 'plinth', [inner * 2, floorY - .016, .015], board,
  [0, (floorY - .016) / 2, faceZ - .039], [0, -.09, .19], () => [
    box(inner * 2, floorY - .016, .015, white), ...signs.map(s => [cylinder(.0037, .019).rotateZ(q).translate(s * inner, 0, 0), [0xbf9b72]] as Surface)
  ]);

const anchors = signs.map(s => wallAngle(s * (inner - .058), bodyTop - .015, -depth / 2 + .018));
const anchorScrews = anchors.map((p, i) => screw('I', 'anchor-screw-' + i, '角码柜端螺钉', 'y', -1,
  [p.assembledPos[0], bodyTop - .002, p.assembledPos[2]], [0, .105, -.165], .019));
const axles = bins.flatMap(i => signs.map(s => part('J', 'axle-' + i + '-' + s, '带肩翻斗转轴', 'hardware', 'shelf-pin', [.029, .016, .016], metal,
  [s * (inner - .004), pivotY(i), pivotZ], [s * .17, .05, .11], () => [
    [cylinder(.0057, .029).rotateZ(q), steel], [cylinder(.008, .003).rotateZ(q).translate(s * .002, 0, 0), liner],
  ])));
const doorW = inner * 2 - .005;

function doorGeometry(): Surface[] {
  // The opening runs into the upper edge; its rear edge is lower so fingers can reach under the lip.
  function outline(drop: number) {
    const x = doorW / 2, y = faceH / 2;
    return [[-x, -y], [x, -y], [x, y], [x - .048, y], [x - .078, y - drop], [-x + .078, y - drop], [-x + .048, y], [-x, y]]
      .map(([u, v]) => new THREE.Vector2(u, v));
  }
  const rear = outline(.029), front = outline(.016), n = rear.length;
  const vertices: number[] = [], indices: number[] = [];
  for (const [j, loop] of [rear, front].entries()) {
    for (const p of loop) vertices.push(p.x, p.y, j ? .008 : -.008);
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(loop, []))
      indices.push(...(j ? [n + a, n + b, n + c] : [c, b, a]));
  }
  for (let a = 0;a < n;a++) { const b = (a + 1) % n; indices.push(a, b, n + b, a, n + b, n + a); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  g.setIndex(indices); const flat = g.toNonIndexed(); g.dispose(); flat.computeVertexNormals();
  return [[flat, white]];
}
function cheek() {
  const profile = new THREE.Shape();
  profile.moveTo(-.030, -.024); profile.lineTo(.195, -.024); profile.quadraticCurveTo(.224, .115, .108, .241);
  profile.quadraticCurveTo(.049, .297, -.028, .311); profile.closePath();
  profile.holes.push(new THREE.Path().absarc(0, 0, .0061, 0, Math.PI * 2, true));
  for (const [u, v, r] of [[.075, .068, .037], [.047, .166, .028], [.144, .033, .018]]) {
    profile.holes.push(new THREE.Path().absarc(u, v, r, 0, Math.PI * 2, true));
  }
  return profile;
}
const drawers = bins.map(i => {
  const y = binY(i), pivot = pivotY(i), z = pivotZ, wingX = inner - .011;
  const door = part('K', 'front-' + i, '斜切扣手翻斗面板', 'panel', 'panel-wide', [doorW, faceH, .016], board,
    [0, y, faceZ], [0, (i - 1) * .09, .26 + i * .05], doorGeometry);
  const cheeks = signs.map(s => part('L', 'wing-' + i + '-' + s, '模塑扇形导架', 'frame', 'frame-left', [.014, .34, .25], '聚丙烯',
    [s * wingX, pivot, z], [s * .20, (i - 1) * .08, .18], () => {
      const molded = new THREE.ExtrudeGeometry(cheek(), { depth: .005, bevelEnabled: false, curveSegments: 12 }).translate(0, 0, -.0025).rotateY(q);
      return [[molded, liner], ...signs.map(k => box(.008, .222, .005, edge, [-s * .004, .113, -.089 + k * .007])),
      box(.014, .282, .012, liner, [-s * .003, .137, .034]),
      [annulus(.014, .0062, .005).rotateZ(q).translate(-s * .004, 0, 0), liner]];
    }));
  for (const p of cheeks) { p.unpackPos![0] += .143; p.unpackPos![2] += .085; }
  const span = wingX * 2 - .005;
  const floor = part('M', 'tray-' + i, '翻斗承鞋板', 'panel', 'panel-wide', [span, .009, .207], board,
    [0, pivot - .018, z - .069], [0, (i - 1) * .08 - .06, .16 + i * .04], () => [box(span, .009, .207, edge)]);
  const divider = part('N', 'divider-' + i, '分仓隔板', 'panel', 'panel-wide', [span, .222, .009], board,
    [0, pivot + .113, z - .089], [0, (i - 1) * .09, .31 + i * .06], () => [box(span, .222, .009, white)]);
  return { door, cheeks, floor, divider, pivot };
});
stage('放稳两块侧板',
  '将轴孔朝内、窄边朝前，两块侧板平行放到垫板上。', '把两个侧板分别放平。', sides, 'snap',
  '铺平包装纸板，保护侧板棱角。', 'shelf-pin', false, 'protect');
stage('敲入拉条定位销',
  '将四根木销送入两侧后缘的定位孔。', '沿孔轴拔出定位销。', dowels, 'tap-hammer',
  '木销保留外露段，用于接合背拉条。', 'dowel-tap', false);
stage('安装后拉条和顶板',
  '先将两块背拉条接到侧板，再对齐顶板左右两端。', '松开框架后分离顶板和背拉条。', [...rearRails, top], 'snap',
  '确认两条对角线等长，再固定柜框。', 'shelf-pin', false);
stage('锁紧柜框',
  '从两侧和顶部依次紧固连接件。', '托住顶板和拉条，逐颗旋出螺栓。', [...joints, ...lidScrews], 'screw',
  '每个接头先咬合，再交替旋紧。', 'cam-bolt', false);
stage('合上底板与踢脚板',
  '在落地侧板间装入底板，把踢脚板装在前沿后方。', '解开踢脚板，托住底板退出。', [bottom, plinth], 'snap',
  '踢脚板下边与侧板脚端平齐。', 'shelf-pin', false);
stage('扶正柜体并定位角码',
  '靠墙扶正柜体，将角码放到顶板后下方。', '扶稳柜体并解除墙端连接。', anchors, 'snap',
  '请另一人扶住高柜，直到墙端完成固定。', 'wall-bracket', true, 'two-people');
stage('固定防倾倒角码',
  '从下方将角码锁在柜顶，按实际墙体选择紧固件固定另一翼。', '扶住柜体再松开角码螺钉。', anchorScrews, 'screw',
  '先完成墙端固定，再挂翻斗。', 'wall-bracket', true, 'wall');
stage('压入三层转轴',
  '将六只轴销压入两侧内壁对应的轴孔。', '托住并取下翻斗，再抽出轴销。', axles, 'click-latch',
  '轴肩贴平板面，左右两端等高。', 'shelf-pin', true);
const openStages: number[] = [];
for (const [i, bin] of drawers.entries()) {
  const label = ['下层', '中层', '上层'][i];
  stage('挂接' + label + '前板', '将侧翼的前缘卡在前板背面，对正两端轴销后压入。', '托住前板，卸下两侧导架。',
    [bin.door, ...bin.cheeks], 'click-latch',
    '握住前板下沿，避免夹到侧翼。', 'shelf-pin', true, 'protect');
  openStages.push(stage('装入' + label + '承鞋板', '将翻斗拉开，托住前板，依次把承鞋板和隔板送入导槽。', '扶稳翻斗，沿导槽抽出两块内板。',
    [bin.floor, bin.divider], 'slide-track',
    '两端须同时入槽，确保翻斗收回时不碰侧板。', 'shelf-pin', true));
}

export const bissaModel: FurnitureModelDefinition = kit.finish({
  id, series: 'BISSA', cnName: '比萨 三门鞋柜', articleNumber: '905.302.22', category: 'storage', categoryLabel: '储物',
  dimensions: '49 × 28 × 135 cm', subtitle: '窄身斜切扣手翻斗柜', materialSummary: '白色饰面板、聚丙烯导架、金属转轴',
  difficulty: '适中', estimatedMinutes: 50, tagline: '窄身柜沿墙布置，三个斜切扣手藏在门板上沿，向前翻开即可取鞋。', swatchHex: '#f1f0ea', floorRingRadius: Math.hypot(width, depth) / 2 + .10,
  defaultCameraPos: [height * .91, height * .74, height * 1.65], defaultCameraTarget: [0, height / 2, 0], heroCameraPos: [height * .76, height * .67, height * 1.51], heroCameraTarget: [0, height / 2, 0]
});
const prep = bissaModel.prepGuide!;
prep.floorSpace = '约 2.4 × 3 m 的平整地面'; prep.people = '建议两人配合扶正及固定柜体';
prep.tools.push({ id: 'driver', name: '十字螺丝刀', iconKind: 'screwdriver', required: true, workaround: '可用同尺寸十字批头配手动起子。' });
prep.tools[1].workaround = '可展开包装纸箱，垫住柜框棱角。';
prep.notInBoxNote = '墙端固定件需按实际墙体材质选配。';
prep.unpackCameraTarget = [0, 0, (rowZ + rowDepth - .8) / 2]; prep.unpackCameraPos = [0, Math.max(3.8, (rowZ + rowDepth + .8) * 1.55), prep.unpackCameraTarget[2] + 1.15];

for (const [i, bin] of drawers.entries()) {
  const step = bissaModel.steps[openStages[i]], hinge = new THREE.Vector3(0, bin.pivot, pivotZ), angle = .43;
  step.partOverrides = {};
  for (const p of [bin.door, ...bin.cheeks, bin.floor, bin.divider]) {
    const v = new THREE.Vector3(...p.assembledPos).sub(hinge).applyAxisAngle(new THREE.Vector3(1, 0, 0), angle).add(hinge);
    step.partOverrides[p.id] = { pos: v.toArray(), rot: [angle, 0, 0] };
  }
  for (const c of step.callouts!) c.pos = step.partOverrides[c.partIds![0]].pos;
  step.loupe!.anchorPos = step.partOverrides[bin.divider.id].pos;
}
