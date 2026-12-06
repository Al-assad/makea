import { createRoundedRectShape } from '../three/materials';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { stoolAssembly, zero, steel, cylinder, socketScrew, type Surface } from './kyrre';
import type { BuildInteractionKind, FurnitureModelDefinition, PartSpec, StepSpec, Vec3 } from '../types/furniture';

const id = 'ikea-80586144', height = 1.9, width = 0.79, depth = 0.35;
type Finish = Surface[1];
const signs = [-1, 1] as const, q = Math.PI / 2;
const kit = stoolAssembly(id, height);
function box(w: number, h: number, d: number, material: Finish, pos: Vec3 = zero, r = .001): Surface {
  return [new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 4, h / 4, d / 4)).translate(...pos), material];
}
function pipe(a: Vec3, b: Vec3, r: number, material: Finish): Surface {
  const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b), axis = end.clone().sub(start);
  const g = cylinder(r, axis.length(), 16);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.normalize()));
  return [g.translate(...start.lerp(end, .5).toArray()), material];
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
  const target: Vec3 = upright ? [0, height * .50, 0] : [0, depth / 2, -.225];
  const dist = upright ? height * 1.45 : width * 1.60;
  const index = kit.step(title, how, undo, tip, ps, false, {
    stagePose: upright ? { pos: zero, rot: zero } : { pos: [0, depth / 2, 0], rot: [-q, 0, 0] },
    cameraPos: [target[0] + dist * .80, target[1] + dist * .68, target[2] + dist], cameraTarget: target,
    hardwareBadge: { iconKind: focus.iconKind!, count: ps.filter(p => p.partCode === focus.partCode).length, label: focus.name },
    loupe: { kind: loupe, anchorPos: point, caption: tip }, caution: { icon: caution, text: tip }
  });
  kit.task(index, title, ps, kind); return index;
}

const charcoal: Finish = [0x373839], trim: Finish = [0x454747, true], rubber: Finish = [0x28292a];
const tube = '黑色粉末涂层钢管', xLeg = .375, zFoot = .152, seatY = .45;
const frames = signs.map(s => part('A', 'end-' + s, '换鞋凳侧框', 'frame', 'frame-left', [.026, .44, .33], tube,
  [s * xLeg, .225, 0], [s * .20, -.04, 0], () => [
    ...signs.map(z => box(.024, .44, .024, charcoal, [0, 0, z * zFoot])),
    ...[.085, .248, .432].map(y => box(.024, .019, .288, charcoal, [0, y - .225, 0])),
  ]));
const feet = signs.flatMap(s => signs.map(f => part('B', 'foot-' + s + '-' + f, '防滑脚套', 'hardware', 'foot', [.025, .015, .025], '热塑橡胶',
  [s * xLeg, .006, f * zFoot], [s * .12, -.12, f * .08], () => [box(.025, .010, .025, rubber), box(.020, .009, .020, rubber, [0, .007, 0])])));
const shoeLevels = [.093, .256];
const shelves = shoeLevels.map((y, i) => part('C', 'shoe-grid-' + i, '焊接鞋架层板', 'panel', 'panel-wide', [.737, .016, .297], tube,
  [0, y, 0], [0, (i - 1) * .14, .12 + i * .09], () => {
    const elements: Surface[] = [];
    for (const f of signs) elements.push(box(.734, .016, .014, trim, [0, 0, f * .140]), box(.014, .016, .287, trim, [f * .360, 0, 0]));
    for (let n = 0;n < 21;n++)elements.push(pipe([-.334 + n * .0334, .002, -.14], [-.334 + n * .0334, .002, .14], .003, charcoal));
    return elements;
  }));
// The two mast sockets pass through the rolled rear edge of the seat.
function seatSkin(): Surface {
  const panel = createRoundedRectShape(.79, .35, .005);
  for (const s of signs) {
    const x = s * xLeg, z = .151, t = .0124, hole = new THREE.Path();
    hole.moveTo(x - t, z - t); hole.lineTo(x - t, z + t); hole.lineTo(x + t, z + t); hole.lineTo(x + t, z - t); hole.closePath();
    panel.holes.push(hole);
  }
  return [new THREE.ExtrudeGeometry(panel, { depth: .004, bevelEnabled: false, curveSegments: 12 }).rotateX(-q).translate(0, .0065, 0), charcoal];
}
const seat = part('D', 'seat', '卷边换鞋凳面', 'panel', 'step-top', [.79, .021, .35], '黑色烤漆钢板',
  [0, seatY, -.001], [0, .16, .18], () => [
    seatSkin(),
    ...signs.flatMap(s => [box(.776, .017, .002, trim, [0, 0, s * .173]), box(.002, .017, .338, trim, [s * .393, 0, 0])]),
    ...[-.083, .083].map(z => box(.76, .012, .014, trim, [0, -.003, z])),
  ]);
const mastHeight = 1.439;
// Punch the bolt openings through both side walls. The open square end fits over the bench spigot.
function mastWalls(): Surface[] {
  const plate = createRoundedRectShape(.023, mastHeight, .0006);
  for (const y of [.48, 1.61, 1.872]) {
    const hole = new THREE.Path();
    hole.absarc(0, y - .453 - mastHeight / 2, .0032, 0, Math.PI * 2, true);
    plate.holes.push(hole);
  }
  return signs.flatMap((s): Surface[] => [
    [new THREE.ExtrudeGeometry(plate, {depth: .0014, bevelEnabled: false})
      .translate(0, 0, -.0007).rotateY(q).translate(s * .0108, 0, 0), charcoal],
    box(.0202, mastHeight, .0014, charcoal, [0, 0, s * .0108]),
  ]);
}
const masts = signs.map(s => part('E', 'upright-' + s, '挂衣后立柱', 'frame', 'panel-tall', [.023, mastHeight, .023], tube,
  [s * xLeg, .453 + mastHeight / 2, -.152], [s * .23, .17, -.13], () => [
    ...mastWalls(), box(.019, .078, .019, trim, [0, -mastHeight / 2 - .004, 0]),
    box(.0235, .003, .0235, rubber, [0, mastHeight / 2 - .0015, 0]),
  ]));
const hookRail = part('F', 'hanger', '挂钩横杆', 'rail', 'rail-label', [.73, .036, .019], tube,
  [0, 1.61, -.149], [0, .11, .16], () => [box(.73, .036, .019, charcoal), ...signs.map(s => box(.020, .027, .023, trim, [s * .354, 0, 0]))]);
const hooks = Array.from({ length: 6 }, (_, i) => part('G', 'hook-' + i, '回弯挂衣钩', 'hardware', 'shelf-pin', [.023, .080, .061], '烤漆钢',
  [(i - 2.5) * .111, 1.60, -.139], [0, .035, .19 + i * .01], () => {
    const curve = new THREE.CatmullRomCurve3([[0, .026, -.019], [0, .032, 0], [0, .017, .012], [0, -.031, .018], [0, -.034, .041], [0, -.016, .048]]
      .map(([x, y, z]) => new THREE.Vector3(x, y, z)));
    return [[new THREE.TubeGeometry(curve, 30, .004, 10, false), trim], [new THREE.SphereGeometry(.006, 14, 10).translate(0, -.016, .048), charcoal]];
  }));
const arms = signs.map(s => part('H', 'upper-arm-' + s, '顶架悬臂', 'frame', 'rail-label', [.022, .142, .314], tube,
  [s * xLeg, 1.817, -.012], [s * .18, .16, .08], () => [
    box(.022, .020, .313, charcoal, [0, .06, 0]),
    pipe([0, -.067, -.134], [0, .056, .096], .006, trim),
    box(.022, .132, .016, charcoal, [0, -.002, -.138]),
  ]));
const crown = part('I', 'crown', '顶层置物架', 'panel', 'panel-wide', [.789, .021, .316], tube,
  [0, 1.889, -.014], [0, .22, .06], () => [
    ...signs.flatMap(s => [box(.786, .019, .014, charcoal, [0, 0, s * .150]), box(.014, .019, .296, charcoal, [s * .386, 0, 0])]),
    ...Array.from({ length: 15 }, (_, i) => pipe([-.349 + i * .05, 0, -.15], [-.349 + i * .05, 0, .15], .0036, trim)),
  ]);
function frameBolt(key: string, code: string, x: number, y: number, z: number) {
  const s = Math.sign(x), p = part(code, key, '内六角框架螺栓', 'hardware', 'screw', [.023, .012, .012], '镀锌钢',
    [x, y, z], [s * .19, .044, z > 0 ? .09 : -.09], id => socketScrew(id, .021));
  p.assembledRot = [0, 0, s * q]; p.unpackRot = [0, 0, q]; p.unpackPos![1] = .009; p.screwAxis = 'x'; return p;
}
const benchBolts = signs.flatMap(s => shoeLevels.flatMap((y, i) => signs.map(f => frameBolt('shoe-bolt-' + s + i + f, 'J', s * .387, y, f * .14))));
const seatBolts = signs.flatMap(s => signs.map(f => {
  const p = part('K', 'seat-bolt-' + s + f, '凳面固定螺栓', 'hardware', 'screw', [.012, .022, .012], '镀锌钢',
    [s * .375, .427, f * .081], [s * .10, -.13, f * .086], id => socketScrew(id, .022)); p.screwAxis = 'y'; return p;
}));
const topBolts = signs.flatMap(s => [.48, 1.61, 1.872].map((y, i) => frameBolt('mast-bolt-' + s + i, 'J', s * .387, y, -.152)));
const straps = signs.map(s => part('L', 'anchor-' + s, '防倾倒连接片', 'hardware', 'wall-bracket', [.034, .047, .039], '镀锌钢',
  [s * .375, 1.848, -.160], [s * .13, .11, -.15], () => {
    const plate = new THREE.Shape(); plate.moveTo(-.016, -.022); plate.lineTo(.016, -.022); plate.lineTo(.016, .022); plate.lineTo(-.016, .022); plate.closePath();
    plate.holes.push(new THREE.Path().absarc(0, .009, .004, 0, 2 * Math.PI, true));
    return [[new THREE.ExtrudeGeometry(plate, { depth: .002, bevelEnabled: false }).translate(0, 0, -.015), steel], box(.032, .002, .032, steel, [0, -.020, 0])];
  }));
stage('摆放换鞋凳侧框',
  '两块侧框平行放在软垫上，横档开口相对。', '分开侧框并平放。', frames, 'snap',
  '保护接触地面的漆面。', 'shelf-pin', false, 'protect');
stage('套上四个脚套',
  '对准四处管口，压到脚套凸肩与管壁齐平。', '捏住脚套边缘拔下。', feet, 'click-latch',
  '检查四个脚底朝向相同。', 'shelf-pin', false);
stage('放入两层鞋架',
  '依次将两块网架插到侧框下部和中部横档。', '沿横档取出网架。', shelves, 'slide-track',
  '四角均落在同一层横档上。', 'shelf-pin', false);
stage('固定鞋架四角',
  '螺栓从侧框外侧穿入网架两端。', '托住网架后逐颗退栓。', benchBolts, 'screw',
  '两侧轮流收紧，使侧框保持平行。', 'cam-bolt', false);
stage('装上换鞋凳面',
  '把凳面扣到两侧上横档，卷边朝下。', '托住凳面两端并抬起。', [seat], 'snap',
  '确认卷边包住横档。', 'shelf-pin', false);
stage('紧固凳面',
  '从凳面下方对齐四个连接点，拧紧固定螺栓。', '扶住凳面再逐一松栓。', seatBolts, 'screw',
  '四角均贴合横档后再翻正。', 'cam-bolt', false);
stage('扶正凳子并接长后框',
  '扶住两端翻正，将两根长立柱插到后框接头。', '扶住立柱并直向上拔出。', masts, 'slide-track',
  '长立柱安装时请另一人扶住凳架。', 'shelf-pin', true, 'two-people');
stage('接上挂钩横杆',
  '把横杆两端接入立柱内侧安装位。', '扶住横杆并退出两侧。', [hookRail], 'snap',
  '横杆宽面朝前。', 'shelf-pin', true);
stage('卡入六只挂衣钩',
  '将钩背跨过横杆上缘，向下压紧。', '将挂钩向上提起。', hooks, 'click-latch',
  '弯钩向前，圆头朝上。', 'shelf-pin', true);
stage('组合顶架',
  '将斜撑朝下的悬臂接到两根立柱上，再放上置物架。', '取下顶架，拆出两侧悬臂。', [...arms, crown], 'snap',
  '网架前边须同时搭在两侧悬臂上。', 'shelf-pin', true);
stage('紧固上部框架',
  '从下到上依次拧紧接长处、挂钩杆和悬臂螺栓。', '托住架体，按相反顺序退栓。', topBolts, 'screw',
  '两根立柱保持竖直。', 'cam-bolt', true);
stage('固定防倾倒连接片',
  '在立柱背面安装连接片，使用与墙体适配的紧固件固定。', '扶稳架体后解除墙端连接。', straps, 'screw',
  '墙端紧固件按墙体材质选配，固定后再挂衣。', 'wall-bracket', true, 'wall');

export const nipasenModel: FurnitureModelDefinition = kit.finish({
  id, series: 'NIPÅSEN', cnName: '尼坡森 衣架和带鞋柜凳子', articleNumber: '805.861.44', category: 'stool', categoryLabel: '换鞋凳',
  dimensions: '79 × 35 × 190 cm', subtitle: '挂衣框与双层换鞋凳', materialSummary: '粉末涂层钢架、钢网与橡胶', difficulty: '适中', estimatedMinutes: 35,
  tagline: '双层网架托鞋，凳面上方留出挂衣空间，顶层悬臂承托随身物品。', swatchHex: '#373839', floorRingRadius: Math.hypot(width, depth) / 2 + .12,
  defaultCameraPos: [height * .95, height * .72, height * 1.65], defaultCameraTarget: [0, height / 2, 0],
  heroCameraPos: [height * .75, height * .66, height * 1.57], heroCameraTarget: [0, height / 2, 0],
});
const prep = nipasenModel.prepGuide!;
prep.floorSpace = '约 2.4 × 2.8 m 的平整地面'; prep.people = '建议两人扶正高框';
prep.unpackCameraTarget = [0, 0, (rowZ + rowDepth - .80) / 2];
prep.unpackCameraPos = [0, Math.max(3.6, (rowZ + rowDepth + .80) * 1.5), prep.unpackCameraTarget[2] + 1.15];
