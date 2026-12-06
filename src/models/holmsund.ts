import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createRoundedRectShape, finalizeBuiltPart } from '../three/materials';
import { cylinder, socketScrew, stoolAssembly, zero, type Surface } from './kyrre';
import { focus } from './basingenStep';
import type { BuildInteractionKind, FurnitureModelDefinition as FurnitureAssembly, PartSpec, Vec3 } from '../types/furniture';

const fabric = 0x93979c, metal: Surface[1] = [0x62656a, true], wood: Surface[1] = [0xc6a782];
const lining: Surface[1] = [0x64696c], lacquer: Surface[1] = [0x46494c, true];
const signs = [-1, 1] as const;
function box(w: number, h: number, d: number, x = 0, y = 0, z = 0, r = .003) {
  return new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 3, h / 3, d / 3)).translate(x, y, z);
}
function woven(id: string, w: number, h: number, d: number, round: number, soft = false) {
  const g = new RoundedBoxGeometry(w, h, d, 6, round), p = g.attributes.position;
  const uv = g.attributes.uv, normal = g.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const nx = x / (w / 2), ny = y / (h / 2), nz = z / (d / 2);
    // Soft filling pushes the broad face out; the corners remain caught in the seam.
    if (soft) p.setZ(i, z + .027 * nz * Math.max(0, 1 - nx * nx) * Math.max(0, 1 - ny * ny));
    if (Math.abs(normal.getY(i)) > .65) uv.setXY(i, x, z);
    else if (Math.abs(normal.getX(i)) > .65) uv.setXY(i, z, y); else uv.setXY(i, x, y);
  }
  g.computeVertexNormals();
  const pix = new Uint8Array(32 * 32 * 4);
  for (let y = 0; y < 32; y++)for (let x = 0; x < 32; x++) {
    const strand = (Math.floor(x / 4) + Math.floor(y / 4)) % 2 === 0 ? x : y;
    const tone = 225 + (strand % 4 === 1 ? 25 : 0) + (x * 3 + y * 7) % 5;
    pix.set([tone, tone, tone, 255], (x + y * 32) * 4);
  }
  const map = new THREE.DataTexture(pix, 32, 32); map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(42, 42);
  map.colorSpace = THREE.SRGBColorSpace; map.magFilter = THREE.LinearFilter; map.minFilter = THREE.LinearMipmapLinearFilter; map.generateMipmaps = true; map.needsUpdate = true;
  const cloth = new THREE.MeshStandardMaterial({ color: fabric, map, roughness: .98 });
  const mesh = new THREE.Mesh(g, cloth), meshes: THREE.Mesh[] = [mesh], group = new THREE.Group();
  const welt = new THREE.MeshStandardMaterial({ color: 0x7d8185, roughness: .96 });
  // Draw each continuous welt in the plane of its sewn panel.
  const onFace = soft || h > d;
  const ring = createRoundedRectShape(w - .004, (onFace ? h : d) - .004, round * .97).getPoints(10);
  if (ring[0].distanceToSquared(ring[ring.length - 1]) < 1e-12) ring.pop();
  for (const sign of signs) {
    const points = ring.map(v => onFace ? new THREE.Vector3(v.x, v.y, sign * (d / 2 - round * .90)) : new THREE.Vector3(v.x, sign * (h / 2 - round * .90), v.y));
    const path = new THREE.CurvePath<THREE.Vector3>();
    points.forEach((a, i) => path.add(new THREE.LineCurve3(a, points[(i + 1) % points.length])));
    meshes.push(new THREE.Mesh(new THREE.TubeGeometry(path, 180, .0018, 7, true), welt.clone()));
  }
  for (const m of meshes) { m.receiveShadow = m.castShadow = true; group.add(m) }
  const edge = new THREE.LineSegments(new THREE.EdgesGeometry(g, 40), new THREE.LineBasicMaterial({ color: 0x56595c, transparent: true, opacity: .25 }));
  group.add(edge);
  return finalizeBuiltPart(id, { group, meshes, edges: [edge] }, false);
}
export function buildHolmsund(): FurnitureAssembly {
  const kit = stoolAssembly('holmsund', .79);
  const sides: PartSpec[] = [], rails: PartSpec[] = [], wheels: PartSpec[] = [], screws: PartSpec[] = [], seats: PartSpec[] = [], pillows: PartSpec[] = [];
  const storage = kit.piece('storage', 'A', '被褥储物底座', 'frame', '202 × 87 cm', '胶合板、织物衬里', 'frame',
    [0, .208, 0], zero, [0, .09, -.12], [0, .208, -1.86], zero, () => {
      const s: Surface[] = [[box(2.02, .017, .802, 0, 0, .026), wood], [box(1.984, .003, .768, 0, .010, .026), lining]];
      for (const k of signs) {
        s.push([box(.018, .142, .802, k * 1.001, .078, .026), wood], [box(1.984, .142, .018, 0, .078, .026 + k * .392), wood]);
        // The exterior valance hides the front timber rail while leaving the interior accessible.
        if (k === 1) s.push([box(2.018, .163, .012, 0, .071, .431, .005), [fabric]],
          [box(2.014, .003, .003, 0, -.004, .437), lining]);
        for (const z of [-.341, .371]) {
          s.push([box(.044, .200, .065, k * .980, -.108, z), lining], [box(.057, .008, .074, k * .980, -.204, z), lining]);
        }
        for (const z of [-.35, 0, .35]) s.push([box(.023, .020, .069, k * .985, .143, z), lacquer]);
      }
      return s;
    });
  for (const [i, k] of signs.entries()) {
    rails.push(kit.piece('track-' + i, 'B', '伸缩床架侧滑轨', 'rail', '79 cm 双层轨', '镀锌钢', 'rail-hole',
      [k * .944, .130, 0], zero, [k * .22, -.065, .08], [k * .50, .026, -1.02], [0, Math.PI / 2, 0], () => {
        const s: Surface[] = [[box(.006, .048, .785), metal], [box(.021, .005, .785, -k * .008, .021), metal], [box(.021, .005, .785, -k * .008, -.021), metal],
        [box(.007, .032, .745, -k * .010, 0, .012), lacquer]];
        for (const z of [-.31, 0, .31]) s.push([cylinder(.010, .011).rotateZ(Math.PI / 2).translate(-k * .013, -.009, z), metal],
          [box(.046, .066, .032, k * .020, .034, z), lacquer]);
        return s;
      }));
  }
  const carriage = kit.piece('pullout', 'C', '抽拉式床架', 'frame', '186 × 79 cm', '涂层钢、桦木', 'frame',
    [0, .129, .013], zero, [0, -.08, .58], [0, .081, 1.13], zero, () => {
      const s: Surface[] = [];
      for (const k of signs) s.push([box(.027, .038, .766, k * .920, 0, 0), lacquer], [box(1.864, .038, .030, 0, 0, k * .376), lacquer]);
      s.push([box(.030, .038, .730), lacquer]);
      for (let i = 0; i < 15; i++) {
        const x = (i - 7) * .119;
        s.push([box(.071, .012, .724, x, .022, 0), wood]);
        for (const k of signs) s.push([box(.076, .014, .024, x, .021, k * .351), lining]);
      }
      s.push([box(1.975, .149, .036, 0, -.006, .423, .013), [fabric]]);
      for (const x of [-.48, .48]) {
        const curve = new THREE.CatmullRomCurve3([[x - .047, .03, .441], [x - .038, -.012, .451], [x + .038, -.012, .451], [x + .047, .03, .441]].map(v => new THREE.Vector3(...v)));
        s.push([new THREE.TubeGeometry(curve, 28, .005, 7, false), lining]);
      }
      return s;
    });
  for (const [i, k] of signs.entries()) for (const [j, z] of [-.284, .300].entries()) {
    wheels.push(kit.piece('roller-' + i + '-' + j, 'D', '辅助滚轮', 'hardware', 'Ø 60 mm', '橡胶、钢', 'foot',
      [k * .844, .030, z], zero, [k * .20, -.12, .25 + j * .07], [1.04 + (i * 2 + j) * .088, .030, -.63], zero, () => {
        const s: Surface[] = [[cylinder(.030, .020, 36).rotateZ(Math.PI / 2), lining], [cylinder(.011, .030).rotateZ(Math.PI / 2), metal]];
        for (const k of signs) s.push([box(.004, .047, .022, k * .013, .021, 0), metal]);
        s.push([box(.035, .034, .042, 0, .059, 0), lacquer], [box(.047, .006, .047, 0, .078, 0), metal]); return s;
      }));
  }
  const lid = kit.piece('lid', 'E', '储物仓翻盖座板', 'panel', '202 × 80 cm', '胶合板、毡布', 'panel-wide',
    [0, .367, .026], zero, [0, .24, .03], [0, .020, -.41], zero, () => {
      const s: Surface[] = [[box(2.018, .020, .802), wood], [box(2.012, .003, .797, 0, .011, 0), lining]];
      for (const x of [-.72, .72]) s.push([box(.10, .005, .065, x, -.010, -.366), metal], [cylinder(.006, .09).rotateZ(Math.PI / 2).translate(x, -.011, -.394), metal]);
      return s;
    });
  const back = kit.piece('back', 'F', '软包直背板', 'frame', '202 × 61 cm', '织物、泡棉、木框', 'panel-wide',
    [0, .481, -.435], zero, [0, .14, -.30], [0, .061, 2.17], [Math.PI / 2, 0, 0], id => woven(id, 2.020, .610, .120, .040));
  for (const [i, k] of signs.entries()) {
    sides.push(kit.piece('arm-' + i, 'G', '直线扶手', 'frame', '99 × 54 cm', '织物、泡棉、木框', 'frame',
      [k * 1.080, .352, 0], zero, [k * .28, .07, 0], [k * 1.49, .072, -1.30], [0, 0, Math.PI / 2], id => woven(id, .140, .548, .990, .036)));
    for (const [j, z] of [-.32, .27].entries()) {
      const p = kit.piece('joint-' + i + '-' + j, 'H', '侧框内六角螺栓', 'hardware', 'M8 × 50 mm', '镀锌钢', 'screw',
        [k * .986, .295, z], [0, 0, -k * Math.PI / 2], [k * .41, .12, 0], [-1.41 + (i * 2 + j) * .08, .007, -.78], [Math.PI / 2, 0, 0], id => socketScrew(id, .052));
      p.screwAxis = 'x'; screws.push(p);
    }
    seats.push(kit.piece('seat-' + i, 'J', '软包长座垫', 'panel', '101 × 84 cm', '织物、泡棉', 'panel',
      [k * .505, .434, .055], zero, [k * .08, .28, .23], [k * 1.72, .064, .05], zero, id => woven(id, 1.005, .110, .835, .040)));
  }
  for (let i = 0; i < 5; i++) {
    const small = i >= 3;
    const x = small ? (i === 3 ? -.70 : .70) : (i - 1) * .652;
    const w = small ? .457 : .644, h = small ? .275 : .307;
    pillows.push(kit.piece('pillow-' + i, small ? 'L' : 'K', small ? '小靠枕' : '大靠枕', 'panel',
      small ? '46 cm 宽' : '64 cm 宽', '织物、纤维填充', 'panel',
      [x, small ? .630 : .6353, small ? -.035 : -.233], [-.22, small ? (i === 3 ? .13 : -.13) : 0, 0], [x * .16, .30, small ? .25 : -.16],
      [-1.46 + i * .73, small ? .079 : .087, 2.92], [Math.PI / 2, 0, 0], id => woven(id, w, h, small ? .137 : .160, .064, true)));
  }
  function stage(label: string, desc: string, undo: string, tip: string, ps: PartSpec[], interaction: BuildInteractionKind, split = false) {
    const p = ps[0], s = kit.step(label, desc, undo, tip, ps, false, {
      ...focus(p, ps.length, tip, desc, interaction === 'screw' ? 'cam-bolt' : 'shelf-pin'),
      cameraPos: [2.82, 1.68, 3.17], cameraTarget: [0, .37, 0], usesAllenKey: interaction === 'screw'
    });
    if (split) ps.forEach((item, i) => kit.task(s, label + ' · ' + (i + 1), [item], interaction)); else kit.task(s, label, ps, interaction);
  }
  stage('放稳储物底座', '请两人从两端托住底座，避免拖拽。', '抬起木框收纳。', '开口朝上，底部留给抽拉床架。', [storage], 'snap');
  stage('左右滑轨入位', '两条钢轨应水平平行，滑道朝向中间。', '取下左右侧轨。', '挡块位于轨道后端。', rails, 'slide-track', true);
  stage('扣合辅助脚轮', '车轮须能沿沙发进深自由滚动。', '托住床架，取下轮架。', '轮架顶板贴紧床架底部。', wheels, 'click-latch');
  stage('推入抽拉床架', '捏住拉环，双手均匀将床架推入轨道。', '握住拉环水平抽出。', '滚轮朝下，拉环朝前。', [carriage], 'slide-track');
  stage('安装储物翻盖', '扶住盖板后缘，将铰链对准仓后沿。', '托住盖板解除连接。', '盖板平放时四边同高。', [lid], 'snap');
  // The lid rotates around its rear edge. Its centre travels forward of the back frame.
  const lift = .83;
  const lifted: Vec3 = [0, .367 + .401 * Math.sin(lift), -.375 + .401 * Math.cos(lift)];
  kit.step('掀盖查看被褥仓', '座垫尚未放入时，从盖板前缘托起，观察后侧两处铰链与箱内净空。',
    '双手扶住前缘，将盖板缓缓放回支承面。', '后边缘留在箱体后沿。', [lid], false, {
    ...focus(lid, 1, '翻盖绕后侧铰链转动', '落盖时手指远离仓口。', 'shelf-pin', lifted),
    partOverrides: { [lid.id]: { pos: lifted, rot: [-lift, 0, 0] } },
    callouts: [{ id: 'hinged-lid', text: 'E', sub: '打开的储物仓盖', pos: lifted, partIds: [lid.id] }],
    cameraPos: [2.30, 1.98, 2.80], cameraTarget: [0, .39, 0],
  }, true);
  stage('装入后背框', '扶住背板两端，沿底座后缘放入。', '双人直提背板。', '后围布面平整朝外。', [back], 'snap');
  stage('对接两侧扶手', '将直扶手内侧抵住座箱外壁。', '沿水平方向移开扶手。', '两端前缘齐平。', sides, 'snap', true);
  stage('锁紧侧框', '先用手带入螺纹，再对角收紧。', '扶住扶手并退出螺栓。', '螺头坐入内侧安装位。', screws, 'screw');
  stage('铺好两块座垫', '合好储物盖后再放垫。', '托起两块座垫露出仓盖。', '中缝顺直，前沿滚边齐平。', seats, 'snap');
  const rolling = [carriage, ...wheels], extension = .56;
  const extended = Object.fromEntries(rolling.map(p => {
    const [x, y, z] = p.assembledPos;
    return [p.id, { pos: [x, y, z + extension] as Vec3, rot: p.assembledRot }];
  }));
  kit.step('检查抽拉行程', '将床架水平拉出，确认四只脚轮随床架移动，左右轨道没有偏斜。',
    '双手握住拉环，水平推回床架。', '脚轮沿地面滚动，支承前伸的框架。', rolling, false, {
    ...focus(wheels[1], 4, '脚轮随内框前移', '移动前清空前方地面。', 'shelf-pin', extended[wheels[1].id].pos),
    partOverrides: extended, callouts: [{ id: 'extended-carriage', text: 'C', sub: '抽拉床架', pos: extended[carriage.id].pos, partIds: [carriage.id] }],
    cameraPos: [2.67, 1.65, 3.33], cameraTarget: [0, .36, .25],
  }, true);
  stage('排好三只大靠枕', '靠枕下缘放在座垫后方。', '提起大靠枕。', '宽边横放，轻压后贴住背板。', pillows.slice(0, 3), 'snap');
  stage('放好两只小靠枕', '把小靠枕分别放在左右大枕前。', '抱起两侧小靠枕。', '两侧留出自然倾角。', pillows.slice(3), 'snap');
  const result = kit.finish({
    id: 'holmsund', series: 'HOLMSUND', cnName: '霍姆松 三人沙发床', articleNumber: '695.169.25', category: 'sofa', categoryLabel: '三人沙发床',
    dimensions: '230 × 99 × 79 cm', subtitle: '五只松软靠枕与抽拉床架', materialSummary: '中灰织物、木质储物仓和金属滑轨', difficulty: '进阶', estimatedMinutes: 65,
    tagline: '座垫下收纳被褥，前沿拉环带动床架沿双轨伸出。', swatchHex: '#93979C', floorRingRadius: 1.43,
    defaultCameraPos: [2.75, 1.65, 3.22], defaultCameraTarget: [0, .4, 0], heroCameraPos: [2.42, 1.37, 3.10], heroCameraTarget: [0, .40, 0]
  });
  const prep = result.prepGuide!; prep.people = '2 人'; prep.floorSpace = '约 5 × 6 m 的平整地面'; prep.unpackCameraPos = [0, 7.4, 3.3]; prep.unpackCameraTarget = [0, .1, .2];
  prep.tools[1].workaround = '铺平大号包装纸箱，保护织物和地板。';
  return result;
}
