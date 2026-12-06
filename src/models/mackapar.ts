import { createRoundedRectShape } from '../three/materials';
import { createPanelGeometry, type PanelBore } from './panelGeometry';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { stoolAssembly, zero, cylinder, socketScrew, type Surface } from './kyrre';
import type { BuildInteractionKind, FurnitureModelDefinition, PartSpec, StepSpec, Vec3 } from '../types/furniture';

const id = 'ikea-80334759', height = 1.02, width = 0.8, depth = 0.35;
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
  loupe: NonNullable<StepSpec['loupe']>['kind'], upright: boolean, caution: NonNullable<StepSpec['caution']>['icon'] = 'align',
  calloutPositions?: Record<string, Vec3>) {
  const first = ps[0], point = first.assembledPos;
  const hardware = ps.filter(p => p.category === 'hardware'), focus = hardware[0] ?? first;
  const target: Vec3 = upright ? [0, height * .50, 0] : [0, depth / 2, -height * .50];
  const dist = Math.max(height, width) * 1.45;
  const index = kit.step(title, how, undo, tip, ps, false, {
    calloutPositions, stagePose: upright ? { pos: zero, rot: zero } : { pos: [0, depth / 2, 0], rot: [-q, 0, 0] },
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

const t = .017, sideX = .390, inside = sideX - t / 2, footH = .058, floorY = footH + .009, capY = height - .009;
const sideH = height - footH - .036, sideY = (floorY + capY) / 2, wallD = .336;
const tilt = .15, shelfZ = -.014, halfRun = .131, levels = [.292, .521, .750];
const endY = (level: number, zSign: number) => level - zSign * Math.sin(tilt) * halfRun;
const endZ = (s: number) => shelfZ + s * Math.cos(tilt) * halfRun;
// Mill a 4.6 mm groove into the inward face; the back enters it on all four edges.
function groovedEdge(thickness: number, d: number, z: number, inward: number): [number, number][] {
  const h = thickness / 2, b = d / 2, cut = h - .0065;
  const path: [number, number][] = [[-h, -b], [h, -b], [h, z - .0023], [cut, z - .0023], [cut, z + .0023], [h, z + .0023], [h, b], [-h, b]];
  if (inward < 0) { for (const p of path) p[0] *= -1; path.reverse(); }
  return path;
}
function slab(y: 1 | -1): Surface[] {
  const holes: PanelBore[] = [];
  for (const x of signs) for (const f of signs) {
    holes.push({ mouth: [x * sideX, y * .009, f * .088], axis: 'y', side: y, profile: [[0, .0063], [.004, .0063], [.004, .0032], [.018, .0032]] },
      { mouth: [x * sideX, -y * .009, f * .088], axis: 'y', side: y > 0 ? -1 : 1, profile: [[0, .0032]] });
  }
  return [[createPanelGeometry(groovedEdge(.018, depth, -.165, -y), width, holes, { rotation: new THREE.Euler(0, 0, q) }), white]];
}
const sides = signs.map(x => {
  const s = x === 1 ? -1 : 1, holes: PanelBore[] = [];
  for (const level of levels) for (const row of [-.030, 0, .030]) for (const z of signs) {
    holes.push(blind([s * t / 2, endY(level, z) - .005 + row - sideY, endZ(z) + .005], 'x', s, .0028, .012));
  }
  for (const f of signs) for (const y of signs) holes.push(blind([0, y * sideH / 2, f * .088 + .005], 'y', y, .0032, .020));
  const groove = groovedEdge(t, wallD, -.160, s);
  const size: Vec3 = [t, sideH, wallD];
  return part('A', 'side-' + x, '带调节孔侧板', 'panel', 'panel-tall', size, board, [x * sideX, sideY, -.005], [x * .22, 0, 0],
    () => [[createPanelGeometry(groove, sideH, holes), white]]);
});
const floor = part('B', 'base', '柜底承板', 'panel', 'panel-wide', [.80, .018, .35], board, [0, floorY, 0], [0, -.21, 0],
  () => slab(-1));
const cap = part('C', 'top', '覆面顶板', 'panel', 'panel-wide', [.8, .018, .35], board, [0, capY, 0], [0, .22, 0], () => slab(1));
const back = part('D', 'back', '嵌入式薄背板', 'panel', 'back-panel', [.775, sideH + .009, .004], '覆面纤维板',
  [0, sideY, -.165], [0, .03, -.22], () => [box(.775, sideH + .009, .004, edge)]);
const bolts = signs.flatMap(x => signs.flatMap(y => signs.map(z => screw('E', 'frame-bolt-' + x + y + z, '面板连接螺栓', 'y', y,
  [x * sideX, y > 0 ? height - .0026 : footH + .0026, z * .088], [x * .12, y * .12, z * .08], .032))));
const feet = signs.flatMap(x => signs.map(z => part('F', 'foot-' + x + z, '短支撑脚', 'leg', 'foot', [.029, footH, .029], '白色涂层钢管',
  [x * .359, footH / 2, z * .139], [x * .11, -.14, z * .09], () => [box(.027, footH - .004, .027, white, [0, .002, 0]), box(.029, .004, .029, edge, [0, -footH / 2 + .002, 0])])));
const anchors = signs.map(s => wallAngle(s * .302, height - .034, -.155));
const wallScrews = anchors.map((p, i) => screw('I', 'angle-bolt-' + i, '角码固定螺钉', 'y', -1, [p.assembledPos[0], height - .020, -.155],
  [p.explodeOffset[0], .16, -.10], .018));
const trackZ = .143, lane = .0105, bottomTrack = footH + .018, upperTrack = height - .018;
const tracks = signs.map(s => {
  const high = s === 1, rise = high ? .013 : .007, dir = high ? -1 : 1;
  return part(high ? 'J' : 'K', high ? 'head-track' : 'sill-track', high ? '双槽上导轨' : '双槽下滑轨', 'rail', 'rail-pair', [inside * 2, rise + .002, .043],
    '挤压成形塑料', [0, high ? upperTrack : bottomTrack, trackZ], [0, s * .12, .17], () => [
      box(inside * 2, .0022, .043, edge, [0, dir * .001, 0]),
      ...[-.021, 0, .021].map(z => box(inside * 2, rise, .002, liner, [0, dir * rise / 2, z])),
    ]);
});
tracks[1].unpackPos![1] = .016;
const pegs = levels.flatMap((y, i) => signs.flatMap(x => signs.map(z => part('L', 'rest-' + i + x + z, '带肩搁板托钉', 'hardware', 'shelf-pin',
  [.019, .008, .008], metal, [x * (inside - .002), endY(y, z) - .005, endZ(z)], [x * .15, .055, z * .09], () => [
    [cylinder(.0027, .019, 20).rotateZ(q), steel], [cylinder(.004, .003, 20).rotateZ(q).translate(-x * .002, 0, 0), steel]
  ]))));
function gridShelf() {
  const elements: Surface[] = [];
  for (const s of signs) elements.push(
    [cylinder(.0044, inside * 2 - .008, 16).rotateZ(q).translate(0, 0, s * halfRun), white],
    [cylinder(.0042, halfRun * 2, 16).rotateX(q).translate(s * (inside - .008), 0, 0), white]);
  // Rods cross at two elevations. The front return keeps shoes on the inclined shelf.
  for (let k = -10;k <= 10;k++)elements.push([cylinder(.0021, .262, 10).rotateX(q).translate(k * .034, .001, 0), white]);
  for (let k = -3;k <= 3;k++)elements.push([cylinder(.0019, inside * 2 - .013, 10).rotateZ(q).translate(0, -.0025, k * .034), edge]);
  for (const x of [-.35, 0, .35]) elements.push([cylinder(.0023, .024, 12).translate(x, .012, halfRun), white]);
  elements.push([cylinder(.0032, .709, 16).rotateZ(q).translate(0, .024, halfRun), white]);
  return elements;
}
const shelves = levels.map((y, i) => {
  const p = part('M', 'mesh-' + i, '可调倾斜网架', 'panel', 'panel-wide', [inside * 2 - .006, .031, .270], '白色粉末涂层钢丝',
    [0, y, shelfZ], [0, .09 + i * .045, .22 + i * .055], gridShelf);
  p.assembledRot = [tilt, 0, 0]; return p;
});
const doorW = .392, doorH = upperTrack - bottomTrack - .011, doorY = (upperTrack + bottomTrack) / 2 + .001;
const doorZ = (s: number) => trackZ + s * lane;
const doors = signs.map(s => part(s < 0 ? 'N' : 'O', 'slider-' + s, s < 0 ? '内轨推拉门' : '外轨推拉门', 'panel', 'panel-tall', [doorW, doorH, .010], board,
  [s * (inside - doorW / 2), doorY, doorZ(s)], [s * .16, .03, s < 0 ? .24 : .36], () => {
    const face = createRoundedRectShape(doorW, doorH, .002), finger = createRoundedRectShape(.019, .068, .009);
    const at = s * (doorW / 2 - .040);
    face.holes.push(new THREE.Path(finger.getPoints(12).map(p => p.add(new THREE.Vector2(at, .036)))));
    const g = new THREE.ExtrudeGeometry(face, { depth: .008, bevelThickness: .0008, bevelSize: .0008, bevelSegments: 2, curveSegments: 12 }).translate(0, 0, -.004);
    const rim = createRoundedRectShape(.023, .072, .010);
    rim.holes.push(new THREE.Path(finger.getPoints(12)));
    const ring = new THREE.ExtrudeGeometry(rim, { depth: .001, bevelEnabled: false, curveSegments: 12 }).translate(at, .036, .004);
    return [[g, white], [ring, edge]];
  }));
const shoes = doors.flatMap(p => signs.map(s => part('P', 'glide-' + p.partCode + s, '滑门低摩擦导靴', 'hardware', 'shelf-pin', [.029, .009, .013],
  '耐磨塑料', [p.assembledPos[0] + s * .143, bottomTrack + .006, p.assembledPos[2]], [s * .07, .03, .23], () => [
    box(.029, .006, .013, liner), box(.018, .006, .007, edge, [0, .004, 0])
  ])));
const stops = signs.flatMap(x => signs.map(z => part('Q', 'stop-' + x + z, '轨端缓冲止块', 'hardware', 'foot', [.013, .012, .016], '弹性体',
  [x * (inside - .007), upperTrack - .006, doorZ(z)], [x * .13, .105, .19], () => [box(.013, .012, .016, [0xafb1a9])])));
stage('定位两侧板',
  '将两排托钉孔朝内放到软垫上，背槽相对。', '分开两侧板并平放。', sides, 'snap',
  '清理垫板上的硬物，保护饰面。', 'shelf-pin', false, 'protect');
stage('合上底板与背板',
  '先对齐底板两端，再将薄背板沿两侧后槽推入。', '沿槽退回背板，再移走底板。', [floor, back], 'slide-track',
  '背板两边同时入槽。', 'shelf-pin', false);
stage('盖合顶板',
  '顶板包住侧板和背板上沿，再压平两端。', '托住顶板两端抬起。', [cap], 'snap',
  '检查两侧出沿一致。', 'shelf-pin', false);
stage('锁紧柜框',
  '从顶底两端把连接螺栓旋入侧板端部。', '扶稳柜框，交替松开螺栓。', bolts, 'screw',
  '先带入全部螺纹，再分轮锁紧。', 'cam-bolt', false);
stage('安放四只短脚',
  '将脚的安装端接到底板四角。', '托住底板再取下短脚。', feet, 'click-latch',
  '翻正时抬起柜身，避免单脚受力。', 'shelf-pin', false, 'two-people');
stage('靠墙固定角码',
  '扶正柜体，将角码贴住后上沿，先固定柜端，再按墙材固定墙端。', '扶稳柜体后卸下墙端固定件及角码。',
  [...wallScrews, ...anchors], 'screw',
  '固定墙端后再安装滑门。', 'wall-bracket', true, 'wall', { I: wallScrews[1].assembledPos });
stage('装上下双槽轨',
  '让上导轨与下滑轨前后槽分别对正，沿前沿压入。', '从端部依次取下两根轨道。', tracks, 'click-latch',
  '深槽在上，浅槽在下。', 'shelf-pin', true);
stage('扣入网架托钉',
  '按选定高度在各层四角插入托钉，后排略高于前排。', '卸空网架后拔出托钉。', pegs, 'click-latch',
  '同一层左右两端等高。', 'shelf-pin', true);
stage('落入透气网架',
  '将网架后缘送入柜内，再将抬高的挡边落在前侧托钉上。', '托住前缘抬起，再斜向抽出网架。', shelves, 'snap',
  '鞋跟挡杆朝前，四角须落稳。', 'shelf-pin', true);
stage('卡好滑门导靴',
  '将四个导靴扣到两扇门下端的安装位。', '托住门板，退出导靴。', shoes, 'click-latch',
  '两只导靴的承滑面应在同一直线上。', 'shelf-pin', true);
for (const [i, door] of doors.entries()) {
  const name = i ? '外轨' : '内轨';
  stage('挂入' + name + '移门', '先将门顶抬入' + name + '深槽，再将底部导靴垂直落入对应下槽。', '先上提门板，再将下沿退出轨道。', [door], 'slide-track',
    '始终用双手托住门板，防止下沿跳槽。', 'shelf-pin', true, 'protect');
}
stage('扣紧轨端止块',
  '把缓冲止块扣在两条轨道的端部，左右推门检查行程。', '从轨端取下缓冲块。', stops, 'click-latch',
  '让门停在止块处，避免用力撞击侧板。', 'shelf-pin', true);

export const mackaparModel: FurnitureModelDefinition = kit.finish({
  id, series: 'MACKAPÄR', cnName: '马凯帕 鞋柜/储藏', articleNumber: '803.347.59', category: 'storage', categoryLabel: '储物',
  dimensions: '80 × 35 × 102 cm', subtitle: '双轨移门与斜置网架', materialSummary: '白色饰面板、涂层钢丝网和低摩擦滑轨',
  difficulty: '适中', estimatedMinutes: 40, tagline: '两扇移门前后错轨，倾斜网面和前缘挡杆将鞋履收在通风的层架上。', swatchHex: '#f1f0ea', floorRingRadius: Math.hypot(width, depth) / 2 + .10,
  defaultCameraPos: [height * .91, height * .74, height * 1.65], defaultCameraTarget: [0, height / 2, 0], heroCameraPos: [height * .76, height * .67, height * 1.51], heroCameraTarget: [0, height / 2, 0]
});
const prep = mackaparModel.prepGuide!;
prep.floorSpace = '约 2.4 × 3 m 的平整地面'; prep.people = '建议两人配合扶正及固定柜体';
prep.tools.push({ id: 'driver', name: '十字螺丝刀', iconKind: 'screwdriver', required: true, workaround: '可用同尺寸十字批头配手动起子。' });
prep.tools[1].workaround = '可展开包装纸箱，垫住柜框棱角。';
prep.notInBoxNote = '墙端固定件需按实际墙体材质选配。';
prep.unpackCameraTarget = [0, 0, (rowZ + rowDepth - .8) / 2]; prep.unpackCameraPos = [0, Math.max(3.8, (rowZ + rowDepth + .8) * 1.55), prep.unpackCameraTarget[2] + 1.15];

// Show the outer panel travelling over the inner panel while checking the stops.
const travel = mackaparModel.steps[mackaparModel.steps.length - 1], outer = doors[1];
travel.partOverrides = {};
for (const p of [outer, ...shoes.filter(p => p.assembledPos[2] === outer.assembledPos[2])]) {
  travel.partOverrides[p.id] = { pos: [p.assembledPos[0] - .230, p.assembledPos[1], p.assembledPos[2]], rot: zero };
}
