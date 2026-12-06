import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { finalizeBuiltPart } from '../three/materials';
import { stoolAssembly, socketScrew, zero, type Surface } from './kyrre';
import type { FurnitureModelDefinition as FurnitureAssembly, BuildInteractionKind, BuiltPartObject, PartSpec, StepSpec, Vec3 } from '../types/furniture';

const id = 'glostad-sofa', width = 1.21, depth = .78, height = .68, q = Math.PI / 2, signs = [-1, 1] as const;
type Finish = Surface[1];
const cloth: Finish = [0x4e5156], welt: Finish = [0x4b4d51], shadow: Finish = [0x343639], black: Finish = [0x292a2b, true];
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
    const raised = ((x >> 1) + (y >> 1)) % 2 === 0, v = raised ? 253 : 225; pixels.set([v, v, v, 255], (16 * y + x) * 4);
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
export function buildGlostadSofa(): FurnitureAssembly {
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
      stagePose: flipped ? { pos: [0, .312, 0], rot: [Math.PI, 0, 0] } : { pos: zero, rot: zero },
      cameraTarget: target, cameraPos: [1.55, 1.21, 2.00], hardwareBadge: { iconKind: first.iconKind!, label: first.name, count: ps.filter(p => p.partCode === first.partCode).length },
      loupe: { kind: kind === 'screw' ? 'cam-bolt' : 'shelf-pin', anchorPos: first.assembledPos, caption: note }, caution: { icon, text: note }
    });
    kit.task(n, label, ps, kind);
  }

  const xRail = .535, frameY = .257, steelZ = .299;
  const sides = signs.map(s => part('A', 'side-frame-' + s, '钢制侧框', 'frame', 'rail-label', [.028, .093, .67], '黑色涂层钢管',
    [s * xRail, frameY, 0], [s * .20, -.05, 0], () => [
      box(.022, .028, .665, black, [0, -.029, 0]), box(.021, .018, .660, black, [0, .035, 0]),
      ...[-.29, 0, .29].map(z => box(.020, .065, .018, black, [0, .003, z])),
      ...signs.map(f => box(.032, .002, .052, metal, [-s * .004, -.044, f * .293])),
    ]));
  const beams = signs.map(f => part(f < 0 ? 'B' : 'C', 'rail-' + f, f < 0 ? '靠背侧木横梁' : '包布前横梁', 'rail', 'rail-label',
    [1.064, .100, .062], '层压木与包覆织物', [0, frameY, f * steelZ], [0, -.06, f * .16], k => {
      const skin: Surface[] = [box(1.064, .088, .041, wood),
      box(1.061, .021, .022, black, [0, -.041, -f * .018])];
      for (const s of signs) skin.push(box(.055, .073, .002, metal, [s * .501, 0, -f * .022]));
      if (f > 0) skin.push(box(1.067, .101, .031, cloth, [0, .004, .023], .012),
        cord([[-.518, -.035, .037], [0, -.036, .039], [.518, -.035, .037]], welt, .0013));
      return covered(k, skin);
    }));
  // Two diagonal folds in each stamped corner tie its steel side runner to the wooden cross rail.
  const plates = signs.flatMap(s => signs.map(f => part('D', 'bracket-' + s + f, '框角连接座', 'hardware', 'wall-bracket',
    [.077, .048, .071], '冲压钢', [s * .515, .209, f * .293], [s * .13, -.037, f * .10], () => {
      const outline = new THREE.Shape();
      outline.moveTo(-.036, -.033); outline.lineTo(.036, -.033); outline.lineTo(.036, .011); outline.lineTo(.012, .033); outline.lineTo(-.036, .033); outline.closePath();
      for (const [x, z] of [[-.019, -.018], [.016, -.015], [0, .01]])
        outline.holes.push(new THREE.Path().absarc(x, z, .0035, 0, Math.PI * 2, true));
      return [[new THREE.ExtrudeGeometry(outline, { depth: .003, bevelEnabled: false }).rotateX(-q), black],
      box(.004, .043, .063, black, [s * .033, .020, 0]), box(.062, .043, .004, black, [0, .020, f * .030])];
    })));
  const frameBolts = plates.flatMap((p, i) => signs.map(f => bolt('E', 'frame-bolt-' + i + f,
    [p.assembledPos[0] + f * .020, .215, p.assembledPos[2] - .014], 'y', -1, .023, [p.explodeOffset[0], -.10, p.explodeOffset[2]])));
  const legs = signs.flatMap(s => signs.map(f => part('F', 'tube-leg-' + s + f, '外斜圆管腿', 'leg', 'leg', [.073, .210, .068],
    '黑色粉末涂层钢管', [s * .539, .109, f * .318], [s * .15, -.16, f * .13], () => {
      const a: Vec3 = [s * .024, -.105, f * .024], b: Vec3 = [-s * .024, .105, -f * .025];
      const axis = new THREE.Vector3(...b).sub(new THREE.Vector3(...a));
      const hole = new THREE.Shape(); hole.absarc(0, 0, .013, 0, 2 * Math.PI, false);
      hole.holes.push(new THREE.Path().absarc(0, 0, .0109, 0, 2 * Math.PI, true));
      const g = new THREE.ExtrudeGeometry(hole, { depth: axis.length(), bevelEnabled: false, curveSegments: 14 })
        .translate(0, 0, -axis.length() / 2).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), axis.normalize()));
      return [[g, black], shaft([-s * .023, .089, -f * .022], [-s * .025, .109, -f * .025], .014, .014, black)];
    })));
  const feet = legs.map((p, i) => {
    const [x, , z] = p.assembledPos, s = Math.sign(x), f = Math.sign(z);
    return part('G', 'glide-' + i, '圆管防滑脚塞', 'hardware', 'foot', [.027, .016, .027], '聚丙烯',
      [x + s * .024, .004, z + f * .024], [s * .13, -.13, f * .10], () => [
        shaft([0, -.004, 0], [0, .001, 0], .013, .013, rubber), shaft([0, .001, 0], [-s * .002, .012, -f * .002], .0108, .0108, rubber),
        shaft([-s * .001, .006, -f * .001], [-s * .0015, .008, -f * .0015], .0115, .0115, rubber)]);
  });
  const deck = part('H', 'deck', '拉紧式座面承托层', 'panel', 'panel-wide', [1.085, .014, .661], '弹力织带和防尘布',
    [0, .303, .014], [0, .12, .12], k => {
      const fabric: Surface[] = [];
      for (let n = 0;n < 8;n++) {
        const x = -.462 + n * .132;
        fabric.push(box(.071, .004, .650, shadow, [x, 0, 0]));
        for (const f of signs) fabric.push(box(.068, .003, .008, metal, [x, .002, f * .312]));
      }
      for (const z of [-.202, 0, .202]) fabric.push(box(1.08, .004, .044, shadow, [0, .003, z]));
      fabric.push(box(1.085, .002, .661, cloth, [0, .006, 0], .0008));
      return covered(k, fabric);
    });
  const rear = part('I', 'rear-frame', '织物靠背支撑框', 'frame', 'back-panel', [1.095, .347, .034], '涂层钢管与克尼萨织物',
    [0, .450, -.35735], [0, .14, -.18], k => {
      const parts: Surface[] = [box(1.087, .333, .017, cloth, zero, .008),
      box(1.076, .021, .021, black, [0, .1545, -.005]), box(1.077, .022, .025, black, [0, -.151, -.003]),
      box(1.080, .012, .056, shadow, [0, -.092, .023])];
      for (const s of signs) parts.push(box(.021, .335, .022, black, [s * .532, 0, -.004]), box(.017, .067, .015, metal, [s * .515, -.180, 0]));
      return covered(k, parts);
    });
  rear.assembledRot = [-.105, 0, 0];
  const arms = signs.map(s => {
    const p = part('J', 'arm-' + s, '薄型外倾扶手', 'frame', 'armchair', [.049, .317, .718], '克尼萨织物、泡棉与钢件',
      [s * .56982, .379, .012], [s * .22, .06, .02], k => {
        const panel = softPanel([.718, .317, .042], 'back', [], .018, .004);
        for (const [geo] of panel) geo.rotateY(s * q);
        for (const f of signs) panel.push(box(.014, .048, .038, black, [-s * .019, -.116, f * .224]));
        return covered(k, panel);
      });
    p.assembledRot = [0, 0, -s * .097]; return p;
  });
  const armBolts = signs.flatMap(s => signs.map(f => bolt('K', 'arm-bolt-' + s + f, [s * .526, .261, f * .224 + .012], 'x', -s, .036, [s * .16, .06, f * .10])));
  const backBolts = signs.map(s => bolt('L', 'back-bolt-' + s, [s * .515, .281, -.327], 'z', -1, .031, [s * .07, .055, -.15]));
  const seat = part('M', 'bench-pad', '中央明线双人坐垫', 'panel', 'panel-wide', [1.083, .105, .591], '克尼萨织物与泡棉',
    [0, .360, .0945], [0, .16, .21], k => covered(k, softPanel([1.083, .105, .591], 'seat', [0], .029, .009)));
  const pillows = signs.map(s => {
    const p = part('N', 'pillow-' + s, '独立靠垫', 'panel', 'panel-tall', [.539, .313, .127], '克尼萨织物与纤维填料',
      [s * .272, .524, -.263], [s * .06, .21, -.085], k => covered(k, softPanel([.539, .313, .127], 'back', [], .056, .022)));
    p.assembledRot = [-.194, 0, 0]; return p;
  });
  // Turn the cushion faces up so the crown and piping clear the unpack mat.
  for (const rail of sides) rail.unpackRot = [0, 0, -Math.sign(rail.assembledPos[0]) * q];
  beams[1].unpackRot = [-q, 0, 0]; rear.unpackRot = [-q, 0, 0];
  for (const leg of legs) leg.unpackPos![1] = .042;
  for (const pillow of pillows) pillow.unpackRot = [-q, 0, 0];
  step('平放两侧钢框',
    '在地垫上将两个钢框对称排开，脚座安装位朝上。', '分开钢框并移到软垫。', sides, 'snap', '钢框下垫纸板，保护烤漆。', true, 'protect');
  step('连接前后横梁',
    '让包布横梁朝前，再将两端贴住侧框。', '分离前后横梁。', beams, 'snap', '前后各保持两端齐平。', true);
  step('放入冲压角座',
    '角板两道折边各贴住一根梁，对齐底部螺孔。', '从框角取出角座。', plates, 'click-latch', '四块角座的折边均向框内。', true);
  step('紧固框角',
    '每个角座穿入两颗螺栓，轮流锁紧。', '扶住框架后逐颗旋松。', frameBolts, 'screw', '先带入八处螺纹，再逐角收紧。', true);
  step('装入外斜管腿',
    '把四根管腿接入角座，长轴向四角外张。', '握住腿根并退出角座。', legs, 'click-latch', '压到管口上缘与安装座相接。', true);
  step('压好四只脚塞',
    '把窄端推入管口，平脚垫朝地面。', '捏住脚垫凸缘并拔下。', feet, 'click-latch', '脚塞凸肩贴住管口。', true);
  step('翻正并挂好承托层',
    '两人握住横梁翻正沙发，再把承托层拉平固定。', '沿座框边缘解开承托层。', [deck], 'click-latch', '双手托住底框，避免用单腿作支点。', false, 'two-people');
  step('插入织物后框',
    '将靠背底端两处连接片对准后横梁后落下。', '扶住后框两端向上提离。', [rear], 'slide-track', '两个插片需同时到底。');
  step('挂上纤薄扶手',
    '使两侧扶手上沿略向外倾，对平座框安装孔。', '托住扶手向外退出。', arms, 'snap', '确认弧形边缝朝外。');
  step('固定扶手和后框',
    '在座框内侧紧固扶手四处及靠背两处接头。', '扶住相应框件后退出连接螺栓。', [...armBolts, ...backBolts], 'screw', '连接件牢固后再放入软垫。');
  step('铺平通长坐垫',
    '将有明线的一面朝上，坐垫后沿贴近靠背。', '从前缘抬走坐垫。', [seat], 'snap', '坐垫中央缝线与座框中心对齐。');
  step('放好两只靠垫',
    '分别托住两只靠垫，让底边落在座面后侧，背面倚住后框。', '分别取出左右靠垫。', pillows, 'snap', '将两只靠垫的上缘理齐。');
  const model = kit.finish({
    id, series: 'GLOSTAD', cnName: '鲁斯达 双人沙发', articleNumber: '204.890.13', category: 'sofa', categoryLabel: '双人沙发',
    dimensions: '121 × 78 × 68 cm', materialSummary: '深灰克尼萨织物、钢木底框与黑色圆管腿', subtitle: '外倾薄扶手与独立双靠垫',
    difficulty: '轻松', estimatedMinutes: 20, tagline: '两只靠垫并排倚在薄后框上，通长坐垫的一条中央明线划出两个座位。',
    swatchHex: '#4E5156', floorRingRadius: width * .63,
    defaultCameraPos: [width * 1.19, 1.10, width * 1.66], defaultCameraTarget: [0, height * .49, 0],
    heroCameraPos: [width * 1.02, .98, width * 1.46], heroCameraTarget: [0, height * .49, 0]
  });
  const prep = model.prepGuide!; prep.people = '两人配合翻正座框'; prep.floorSpace = '预留约 3 × 3 m，展开包装纸板保护织物。';
  prep.tools[1].workaround = '可将包装纸箱摊平，垫在座框和布艺部件下面。';
  prep.unpackCameraTarget = [0, 0, (rowZ + rowD - 1.05) / 2]; prep.unpackCameraPos = [0, Math.max(4.7, (rowZ + rowD + 1.05) * 1.6), prep.unpackCameraTarget[2] + 1.55];
  return model;
}
