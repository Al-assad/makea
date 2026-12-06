import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { finalizeBuiltPart } from '../three/materials';
import { stoolAssembly, socketScrew, zero, type Surface } from './kyrre';
import type { FurnitureModelDefinition as FurnitureAssembly, BuildInteractionKind, BuiltPartObject, PartSpec, StepSpec, Vec3 } from '../types/furniture';

const id = 'linanas', width = 1.37, depth = .80, height = .77, q = Math.PI / 2, signs = [-1, 1] as const;
type Finish = Surface[1];
const cloth: Finish = [0x5a5e63], welt: Finish = [0x55595e], shadow: Finish = [0x343639], black: Finish = [0x292a2b, true];
const metal: Finish = [0x929392, true], wood: Finish = [0xc4a580], rubber: Finish = [0x28292b];
function box(w: number, h: number, d: number, f: Finish, pos: Vec3 = zero, r = .002): Surface {
  return [new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 3, h / 3, d / 3)).translate(...pos), f];
}
function shaft(a: Vec3, b: Vec3, r0: number, r1: number, finish: Finish, n = 24): Surface {
  const v = new THREE.Vector3(...a), end = new THREE.Vector3(...b), axis = end.clone().sub(v);
  const g = new THREE.CylinderGeometry(r1, r0, axis.length(), n);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.normalize()));
  return [g.translate(...v.lerp(end, .5).toArray()), finish];
}
function cord(points: Vec3[], finish: Finish, r = .0016, closed = false): Surface {
  const path = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)), closed);
  return [new THREE.TubeGeometry(path, Math.max(20, points.length * 2), r, 7, closed), finish];
}
// Round the box edges, crown the foam and cinch its face along the actual stitch line.
function softPanel(size: Vec3, face: 'back' | 'seat', seams: number[], radius: number, loft: number): Surface[] {
  const [w, h, d] = size, half = [w / 2, h / 2, d / 2], g = new THREE.BoxGeometry(w, h, d, 64, face === 'back' ? 22 : 6, face === 'seat' ? 24 : 6);
  function point(raw: Vec3): Vec3 {
    const c = raw.map((v, i) => THREE.MathUtils.clamp(v, -half[i] + radius, half[i] - radius)) as Vec3;
    const normal = new THREE.Vector3(raw[0] - c[0], raw[1] - c[1], raw[2] - c[2]).normalize();
    const p = new THREE.Vector3(...c).addScaledVector(normal, radius);
    const u = raw[0] / half[0], v = face === 'back' ? raw[1] / half[1] : raw[2] / half[2], n = face === 'back' ? normal.z : normal.y;
    const crown = (1 - u * u) * (1 - v * v);
    const pinch = seams.reduce((sum, x) => sum + Math.exp(-(((u - x) / .026) ** 2)), 0) * .0055;
    const lift = Math.max(0, n) * (loft * crown - pinch * (1 - v * v));
    if (face === 'back') p.z += lift; else p.y += lift;
    return p.toArray();
  }
  const attr = g.getAttribute('position');
  for (let j = 0;j < attr.count;j++) { const v = point([attr.getX(j), attr.getY(j), attr.getZ(j)]); attr.setXYZ(j, ...v); }
  g.computeVertexNormals();
  const surfaces: Surface[] = [[g, cloth]];
  const facePoint = (x: number, t: number) => point(face === 'back' ? [x * w / 2, t * h / 2, d / 2] : [x * w / 2, h / 2, t * d / 2]);
  const corners: Vec3[] = [];
  for (const [x, v, dx, dv] of [[-1, -1, 2, 0], [1, -1, 0, 2], [1, 1, -2, 0], [-1, 1, 0, -2]])
    for (let k = 0;k < 16;k++)corners.push(facePoint(x + dx * k / 16, v + dv * k / 16));
  surfaces.push(cord(corners, welt, .0015, true));
  for (const x of seams) surfaces.push(cord(Array.from({ length: 25 }, (_, i) => facePoint(x, i / 12 - 1)), welt, .00085));
  return surfaces;
}
function weave() {
  const pixels = new Uint8Array(16 * 16 * 4);
  for (let y = 0;y < 16;y++)for (let x = 0;x < 16;x++) {
    const raised = (x + (y >> 1)) % 4 < 2, v = raised ? 253 : 225; pixels.set([v, v, v, 255], (16 * y + x) * 4);
  }
  const tex = new THREE.DataTexture(pixels, 16, 16); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(70, 55);
  tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.needsUpdate = true; return tex;
}
function covered(key: string, surfaces: Surface[]): BuiltPartObject {
  const group = new THREE.Group(), meshes: THREE.Mesh[] = [], edges: THREE.LineSegments[] = [];
  const texture = weave();
  for (const [geo, f] of surfaces) {
    const fabric = f === cloth || f === welt, mat = new THREE.MeshStandardMaterial({ color: f[0], map: fabric ? texture : null, roughness: fabric ? .93 : .72, metalness: f[1] ? .68 : .01 });
    const mesh = new THREE.Mesh(geo, mat); mesh.castShadow = mesh.receiveShadow = true; group.add(mesh); meshes.push(mesh);
    const outline = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 55), new THREE.LineBasicMaterial({ color: 0x383a3b, transparent: true, opacity: .18 }));
    group.add(outline); edges.push(outline);
  }
  return finalizeBuiltPart(key, { group, meshes, edges }, false);
}
export function buildLinanas(): FurnitureAssembly {
  const kit = stoolAssembly(id, height);
  let rowX = -1.4, rowZ = -1.05, rowD = 0;
  function part(code: string, key: string, name: string, cat: PartSpec['category'], icon: string, size: Vec3, mat: string, pos: Vec3, out: Vec3, make: Parameters<typeof kit.piece>[12]) {
    const [w, h, d] = size, rot: Vec3 = h <= w && h <= d ? zero : w <= d ? [0, 0, q] : [q, 0, 0];
    const flatW = rot[2] ? h : w, flatD = rot[0] ? h : d;
    if (rowX + flatW > 1.4) { rowX = -1.4; rowZ += rowD + .055; rowD = 0; }
    const place: Vec3 = [rowX + flatW / 2, Math.min(...size) / 2 + .004, rowZ + flatD / 2];
    rowX += flatW + .055; rowD = Math.max(rowD, flatD);
    return kit.piece(key, code, name, cat, size.map(v => Math.round(v * 1000)).join(' × ') + ' mm', mat, icon, pos, zero, out, place, rot, make);
  }
  function bolt(code: string, key: string, pos: Vec3, axis: 'x' | 'y' | 'z', sign: number, len: number, out: Vec3) {
    const p = part(code, key, '内六角连接螺栓', 'hardware', 'screw', [.012, len, .012], '镀锌钢', pos, out, k => socketScrew(k, len));
    p.assembledRot = axis === 'x' ? [0, 0, sign * q] : axis === 'z' ? [sign * q, 0, 0] : [sign > 0 ? Math.PI : 0, 0, 0]; p.screwAxis = axis;
    p.unpackRot = [0, 0, q]; p.unpackPos![1] = .009; return p;
  }
  function step(label: string, how: string, undo: string, ps: PartSpec[], kind: BuildInteractionKind, note: string, flipped = false,
    icon: NonNullable<StepSpec['caution']>['icon'] = 'align') {
    const first = ps[0], target: Vec3 = [0, flipped ? .19 : .40, 0];
    const n = kit.step(label, how, undo, note, ps, false, {
      stagePose: flipped ? { pos: [0, .291, 0], rot: [Math.PI, 0, 0] } : { pos: zero, rot: zero },
      cameraTarget: target, cameraPos: [1.55, 1.21, 2.00], hardwareBadge: { iconKind: first.iconKind!, label: first.name, count: ps.filter(p => p.partCode === first.partCode).length },
      loupe: { kind: kind === 'screw' ? 'cam-bolt' : 'shelf-pin', anchorPos: first.assembledPos, caption: note }, caution: { icon, text: note }
    });
    kit.task(n, label, ps, kind);
  }

  const frontZ = .318, sideX = .550, frameY = .226, armX = .623;
  const sideRails = signs.map(s => part('A', 'side-rail-' + s, '座框侧梁', 'frame', 'rail-label', [.044, .120, .680], '桦木与钢件',
    [s * sideX, frameY, 0], [s * .22, -.04, 0], () => [
      box(.040, .120, .680, wood), ...signs.map(f => box(.003, .069, .055, metal, [-s * .021, -.012, f * .287])),
      ...[-.222, 0, .222].map(z => box(.008, .020, .039, wood, [-s * .023, .045, z])),
    ]));
  const rails = signs.map(f => part(f > 0 ? 'B' : 'C', 'cross-rail-' + f, f > 0 ? '包布前围梁' : '后横梁', 'frame', 'rail-label',
    [1.134, .130, f > 0 ? .080 : .052], '木框与聚酯软包', [0, frameY, f * frontZ], [0, -.08, f * .18], k => {
      const parts: Surface[] = [box(1.075, .119, .048, wood)];
      for (const s of signs) parts.push(box(.068, .075, .004, metal, [s * .528, -.011, -f * .025]),
        box(.034, .017, .017, wood, [s * .551, .030, 0]));
      if (f > 0) parts.push(box(1.134, .130, .042, cloth, [0, 0, .029], .017),
        cord([[-.549, -.049, .047], [0, -.050, .050], [.549, -.049, .047]], welt));
      return covered(k, parts);
    }));
  const plates = signs.flatMap(s => signs.map(f => part('D', 'corner-' + s + f, '斜腿安装角板', 'hardware', 'wall-bracket',
    [.085, .023, .085], '黑色喷涂钢', [s * .531, .1635, f * .306], [s * .12, -.12, f * .11], () => {
      const shape = new THREE.Shape();
      shape.moveTo(-.040, -.040); shape.lineTo(.040, -.040); shape.lineTo(.040, .003); shape.lineTo(.003, .040); shape.lineTo(-.040, .040); shape.closePath();
      for (const [x, z, r] of [[0, 0, .005], [-.025, -.024, .0038], [.024, -.024, .0038], [-.024, .024, .0038]])
        shape.holes.push(new THREE.Path().absarc(x, z, r, 0, Math.PI * 2, true));
      return [[new THREE.ExtrudeGeometry(shape, { depth: .004, bevelEnabled: false }).translate(0, 0, -.002).rotateX(-q).rotateY(f * s < 0 ? Math.PI : 0), black],
      box(.007, .021, .074, black, [s * .036, .009, 0]), box(.072, .021, .007, black, [0, .009, f * .036])];
    })));
  const legs = signs.flatMap(s => signs.map(f => part('E', 'leg-' + s + f, '外撇锥形高脚', 'leg', 'leg', [.087, .162, .070], '烤漆钢',
    [s * .556, .081, f * .325], [s * .17, -.16, f * .15], () => [
      shaft([s * .025, -.075, f * .019], [-s * .025, .079, -f * .019], .011, .021, black),
      shaft([s * .025, -.081, f * .019], [s * .025, -.075, f * .019], .011, .011, rubber),
      shaft([-s * .025, .077, -f * .019], [-s * .025, .081, -f * .019], .022, .022, black),
    ])));
  const legBolts = plates.map((p, i) => bolt('F', 'leg-bolt-' + i, [p.assembledPos[0], .168, p.assembledPos[2]], 'y', 1, .025,
    [p.explodeOffset[0], .11, p.explodeOffset[2]]));
  const deck = part('G', 'deck', '弹性织带承托面', 'panel', 'panel-wide', [1.115, .014, .640], '织带与防尘布',
    [0, .288, 0], [0, .13, .10], k => {
      const pieces: Surface[] = [];
      for (let j = 0;j < 10;j++) {
        const x = -.485 + j * .108;
        pieces.push(box(.052, .004, .632, shadow, [x, 0, 0]));
        for (const f of signs) pieces.push(box(.055, .003, .008, metal, [x, .002, f * .302]));
      }
      for (let j = 0;j < 4;j++)pieces.push(box(1.105, .004, .037, shadow, [0, .0026, -.242 + j * .161]));
      pieces.push(box(1.115, .003, .640, cloth, [0, .0055, 0], .001));
      return covered(k, pieces);
    });
  const back = part('H', 'back', '一体式微斜靠背', 'panel', 'panel-tall', [1.143, .462, .107], '聚酯织物与泡棉',
    [0, .540, -.311], [0, .21, -.20], k => {
      const skin = softPanel([1.143, .462, .105], 'back', [-.50, 0, .50], .047, .016);
      for (const s of signs) skin.push(box(.035, .079, .018, black, [s * .492, -.243, 0]),
        box(.043, .012, .023, metal, [s * .492, -.272, 0]));
      return covered(k, skin);
    });
  back.assembledRot = [-.128, 0, 0];
  const backBolts = signs.map(s => bolt('I', 'back-bolt-' + s, [s * .492, .284, -.292], 'z', -1, .034, [s * .08, .065, -.19]));
  // Longitudinal sections control the sweep from the high rear shoulder to the rounded front nose.
  function armSkin(): Surface[] {
    const stations = 32, rings = 40, verts: number[] = [], indices: number[] = [];
    function point(u: number, a: number): Vec3 {
      const taper = Math.sqrt(Math.max(.001, 1 - (Math.max(0, Math.abs(2 * u - 1) - .89) / .11) ** 2));
      const upper = .655 - .103 * u + .012 * Math.sin(Math.PI * u), lower = .164 + .004 * u;
      const shape = (v: number) => Math.sign(v) * Math.abs(v) ** .47;
      return [.062 * taper * shape(Math.cos(a)), (upper + lower) / 2 - .401 + (upper - lower) / 2 * taper * shape(Math.sin(a)), (u - .5) * .80];
    }
    for (let j = 0;j <= stations;j++)for (let i = 0;i < rings;i++) {
      verts.push(...point(j / stations, i / rings * 2 * Math.PI));
      if (j) { const a = (j - 1) * rings + i, b = (j - 1) * rings + (i + 1) % rings; indices.push(a, b, a + rings, b, b + rings, a + rings); }
    }
    for (let i = 1;i < rings - 1;i++)indices.push(0, i + 1, i, stations * rings, stations * rings + i, stations * rings + i + 1);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3)); geo.setIndex(indices);
    const uv: number[] = []; for (let j = 0;j <= stations;j++)for (let i = 0;i < rings;i++)uv.push(i / rings, j / stations);
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.computeVertexNormals();
    return [[geo, cloth], ...signs.map(s => cord(Array.from({ length: 32 }, (_, i) => point(.025 + .95 * i / 31, s > 0 ? .73 : Math.PI - .73)), welt))];
  }
  const arms = signs.map(s => part('J', 'arm-' + s, '弧形包布扶手', 'frame', 'armchair', [.124, .494, .800], '聚酯织物、泡棉和木框',
    [s * armX, .401, 0], [s * .26, .07, 0], k => covered(k, [...armSkin(), ...signs.map(f => box(.012, .047, .036, metal, [-s * .061, -.144, f * .213]))])));
  const armBolts = signs.flatMap(s => signs.map(f => bolt('K', 'arm-bolt-' + s + f, [s * .535, .257, f * .213], 'x', -s, .038, [s * .16, .08, f * .09])));
  const seat = part('L', 'seat', '通长双人坐垫', 'panel', 'panel-wide', [1.128, .128, .618], '聚酯织物与高弹泡棉',
    [0, .356, .080], [0, .22, .20], k => covered(k, softPanel([1.128, .128, .618], 'seat', [], .043, .012)));
  // Lay the painted/covered faces upward and keep projecting fittings off the mat.
  for (const rail of sideRails) rail.unpackRot = [0, 0, -Math.sign(rail.assembledPos[0]) * q];
  rails[1].unpackRot = [-q, 0, 0]; back.unpackRot = [-q, 0, 0];
  for (const leg of legs) leg.unpackPos![1] = .043;
  for (const arm of arms) arm.unpackRot = [0, 0, -Math.sign(arm.assembledPos[0]) * q];
  step('倒放座框侧梁',
    '在软垫上平放两根侧梁，让角板安装面朝上。', '将两侧梁平放收好。', sideRails, 'snap', '先垫好纸板，保护包布面。', true, 'protect');
  step('对接前围与后梁',
    '前围包布面朝沙发前方，对齐两侧榫位后压紧。', '分开前后横梁与侧梁。', rails, 'snap', '两端接缝应平齐。', true);
  step('就位四角安装板',
    '把角板的翻边贴入框架四角，找正中心孔。', '从框角取下安装板。', plates, 'click-latch', '角板须平贴木框。', true);
  step('定位四根锥腿',
    '将粗端贴住角板，每条腿向所在外角倾斜。', '托住腿根并取下高脚。', legs, 'snap', '四个脚垫都应朝向框架以外。', true);
  step('固定锥腿',
    '旋紧四颗脚座螺栓，将锥腿锁在角板上。', '托住脚座再退出螺栓。', legBolts, 'screw', '先让各孔咬合，再交替锁紧。', true);
  step('翻正并铺好承托面',
    '两人翻正底框，把织带承托面固定在框架上沿。', '沿框边揭起承托面。', [deck], 'click-latch', '抬起框架翻转，避免单腿受力。', false, 'two-people');
  step('插入整片靠背',
    '将靠背下端的两只插舌同时送入后梁，布面朝内。', '托住两端抬离后梁。', [back], 'slide-track', '两端插舌均落到止口。');
  step('紧固靠背接头',
    '从后梁内侧锁住两个接头。', '扶住靠背后逐颗退栓。', backBolts, 'screw', '检查靠背左右高度一致。');
  step('安装弧形扶手',
    '把高端朝向靠背，左右扶手分别推到侧梁接头。', '扶住扶手并向外平移。', arms, 'snap', '两侧包边均朝座位外侧。');
  step('锁紧两侧扶手',
    '从座框内侧拧紧每侧前后两个安装点。', '逐颗松开扶手螺栓。', armBolts, 'screw', '确认扶手上缘与靠背衔接平顺。');
  step('放入通长坐垫',
    '让长边平行于前围，将坐垫平放在织带承托面上。', '托起前缘取出坐垫。', [seat], 'snap', '把滚边理顺，左右间隙保持均匀。');
  const model = kit.finish({
    id, series: 'LINANÄS', cnName: '利纳奈斯 双人沙发', articleNumber: '005.122.42', category: 'sofa', categoryLabel: '双人沙发',
    dimensions: '137 × 80 × 77 cm', materialSummary: '深灰聚酯织物、泡棉、木座框与斜锥形钢腿', subtitle: '一体微斜靠背与弧形扶手',
    difficulty: '轻松', estimatedMinutes: 25, tagline: '深灰整片靠背略向后倾，扶手由后肩向前收低，露出四根黑色锥腿。',
    swatchHex: '#5A5E63', floorRingRadius: width * .63,
    defaultCameraPos: [width * 1.19, 1.10, width * 1.66], defaultCameraTarget: [0, height * .49, 0],
    heroCameraPos: [width * 1.02, .98, width * 1.46], heroCameraTarget: [0, height * .49, 0]
  });
  const prep = model.prepGuide!; prep.people = '两人配合翻正座框'; prep.floorSpace = '预留约 3 × 3 m，展开包装纸板保护织物。';
  prep.tools[1].workaround = '可将包装纸箱摊平，垫在座框和布艺部件下面。';
  prep.unpackCameraTarget = [0, 0, (rowZ + rowD - 1.05) / 2]; prep.unpackCameraPos = [0, Math.max(4.7, (rowZ + rowD + 1.05) * 1.6), prep.unpackCameraTarget[2] + 1.55];
  return model;
}
