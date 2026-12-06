import { finalizeBuiltPart } from '../three/materials';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { stoolAssembly, zero, cylinder, annulus, type Surface } from './kyrre';
import type { BuildInteractionKind, FurnitureModelDefinition, PartSpec, StepSpec, Vec3 } from '../types/furniture';

const id = 'ikea-10339331', height = 1.49, width = 0.74, depth = 0.51;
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

const enamel: Finish = [0xecebe5], poly: Finish = [0xe4e3d9], hem: Finish = [0xc7c8c0], nickel: Finish = [0x919995, true];
const xPole = .354, zPole = .237, base = .048, eave = 1.378, ridge = 1.481;
const corners = signs.flatMap(x => signs.map(z => [x, z] as const));
const material = '白色涂层钢管';
function across(w: number, pos: Vec3, finish: Finish): Surface {
  return [annulus(.008, .0064, w).rotateZ(q).translate(...pos), finish];
}
const feet = corners.map(([x, z]) => part('A', 'corner-' + x + '-' + z, '三通角座', 'hardware', 'foot', [.044, .055, .044], '模压聚丙烯',
  [x * xPole, base, z * zPole], [x * .14, -.07, z * .10], () => [
    box(.031, .035, .031, poly), [annulus(.012, .009, .028).translate(0, .017, 0), hem],
    [annulus(.011, .0083, .031).rotateZ(q).translate(-x * .014, 0, 0), poly],
    [annulus(.011, .0083, .031).rotateX(q).translate(0, 0, -z * .014), poly],
    box(.031, .033, .031, hem, [0, -.031, 0]),
  ]));
for (const foot of feet) foot.unpackPos![1] = .033;
const longRails = signs.map(z => part('B', 'base-long-' + z, '底框长管', 'rail', 'rail-hole', [.696, .016, .016], material,
  [0, base, z * zPole], [0, -.10, z * .14], () => [across(.696, zero, enamel)]));
const shortRails = signs.map(x => part('C', 'base-short-' + x, '底框短管', 'rail', 'rail-hole', [.016, .016, .462], material,
  [x * xPole, base, 0], [x * .16, -.08, 0], () => [[annulus(.008, .0064, .462).rotateX(q), enamel]]));
const mat = part('D', 'liner', '防水底垫', 'panel', 'panel-wide', [.731, .038, .497], '涂层聚乙烯',
  [0, .051, 0], [0, .085, .16], () => [box(.723, .002, .489, poly), ...signs.flatMap(s => [
    box(.727, .036, .002, hem, [0, .018, s * .246]), box(.002, .036, .493, hem, [s * .364, .018, 0]),
    pipe([-.362, .035, s * .246], [.362, .035, s * .246], .002, enamel),
  ])]);
const tubeLength = eave - base;
const poles = corners.map(([x, z]) => part('E', 'spliced-pole-' + x + '-' + z, '两节插接立管', 'frame', 'panel-tall', [.019, tubeLength, .019], material,
  [x * xPole, base + tubeLength / 2, z * zPole], [x * .19, .07, z * .12], () => [
    [annulus(.0085, .007, tubeLength / 2 - .001).translate(0, -tubeLength / 4, 0), enamel],
    [annulus(.008, .0067, tubeLength / 2 - .001).translate(0, tubeLength / 4, 0), enamel],
    [annulus(.0095, .007, .023), poly], [cylinder(.0026, .004, 12).rotateX(q).translate(0, .010, z * .008), nickel],
  ]));
const bows = signs.map(x => part('F', 'roof-bow-' + x, '双斜面屋脊支架', 'frame', 'frame-left', [.020, .121, .494], material,
  [x * xPole, (eave + ridge) / 2, 0], [x * .17, .18, 0], () => {
    const dy = (ridge - eave) / 2;
    return [...signs.map(z => pipe([0, -dy, z * zPole], [0, dy, 0], .008, enamel)),
    ...signs.map(z => box(.019, .022, .022, poly, [0, -dy, z * zPole])), box(.022, .018, .028, hem, [0, dy, 0])];
  }));
const sockets = signs.map(x => part('G', 'rod-saddle-' + x, '吊杆悬挂座', 'hardware', 'shelf-pin', [.029, .079, .027], '注塑聚丙烯',
  [x * xPole, 1.445, 0], [x * .12, .115, .10], () => [box(.015, .074, .015, hem), [annulus(.014, .010, .024).rotateZ(q).translate(0, -.036, 0), poly]]));
const rail = part('H', 'hanging-rail', '挂衣横杆', 'rail', 'rail-hole', [.72, .019, .019], material, [0, 1.409, 0], [0, .13, .17],
  () => [across(.72, zero, nickel), ...signs.map(s => [cylinder(.010, .003).rotateZ(q).translate(s * .359, 0, 0), poly] as Surface)]);

// Each cloth panel bends slightly between its seams. Normals follow the weave's camber.
function textileWeave() {
  const tile = new Uint8Array(8 * 8 * 4);
  for (let y = 0;y < 8;y++)for (let x = 0;x < 8;x++) {
    const shade = (x % 4 === 0 ? 239 : 251) - (y % 4 === 0 ? 6 : 0);
    tile.set([shade, shade, shade, 255], 4 * (y * 8 + x));
  }
  const map = new THREE.DataTexture(tile, 8, 8, THREE.RGBAFormat);
  map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(85, 150);
  map.magFilter = THREE.LinearFilter; map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true; map.needsUpdate = true; return map;
}
function clothGrid(nx: number, ny: number, sample: (u: number, v: number) => Vec3): THREE.BufferGeometry {
  const vertices: number[] = [], uv: number[] = [], indices: number[] = [];
  for (let j = 0;j <= ny;j++)for (let i = 0;i <= nx;i++) {
    const u = i / nx, v = j / ny; vertices.push(...sample(u, v)); uv.push(u, v);
    if (i && j) { const b = j * (nx + 1) + i; indices.push(b - nx - 2, b - nx - 1, b, b - nx - 2, b, b - 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(indices); g.computeVertexNormals(); return g;
}
const cloth: Finish = [0xf2f1e9], zip: Finish = [0xbbbdb5];
const clothY = .755, frontZ = .25, rollY = 1.224;
class CoverGroup extends THREE.Group {
  private readonly panels: { mesh: THREE.Mesh; openBox: THREE.Box3; foldedBox: THREE.Box3 }[] = [];
  addPanel(mesh: THREE.Mesh, openBox: THREE.Box3, foldedBox: THREE.Box3) {
    mesh.geometry.boundingBox = openBox.clone();
    this.panels.push({ mesh, openBox, foldedBox });
    this.add(mesh);
  }
  private lastFold = -1;

  private pose() {
    const fold = THREE.MathUtils.smoothstep(this.rotation.x, 0, q);
    if (fold === this.lastFold) return;
    this.lastFold = fold;
    for (const { mesh, openBox, foldedBox } of this.panels) {
      mesh.morphTargetInfluences![0] = fold;
      const box = mesh.geometry.boundingBox!;
      box.min.lerpVectors(openBox.min, foldedBox.min, fold);
      box.max.lerpVectors(openBox.max, foldedBox.max, fold);
    }
  }
  override updateMatrixWorld(force?: boolean) { this.pose(); super.updateMatrixWorld(force); }
  override updateWorldMatrix(parents: boolean, children: boolean) { this.pose(); super.updateWorldMatrix(parents, children); }
}
const cover = part('I', 'canvas', '带双拉链卷门的织物罩', 'panel', 'back-panel', [.74, 1.44, .51], '白色聚酯纤维',
  [0, clothY, 0], [0, .27, .24], id => {
    const weave = textileWeave();
    const group = new CoverGroup(), meshes: THREE.Mesh[] = [], edges: THREE.LineSegments[] = [];
    const hang = ([geo, [color, metal]]: Surface) => {
      // Keep the same cloth, hems and zipper throughout the fold. Successive
      // bands zigzag in depth and rise by one layer in the flat orientation.
      const rest = geo.getAttribute('position'), packed = rest.clone();
      for (let i = 0; i < rest.count; i++) {
        const t = THREE.MathUtils.clamp((rest.getY(i) - (.071 - clothY)) / (ridge - .071), 0, 1);
        packed.setXYZ(i, rest.getX(i) * .84, -.196 * Math.cos(3 * Math.PI * t),
          (.5 - t) * .040 + .012 * rest.getZ(i));
      }
      geo.computeBoundingBox();
      const folded = geo.clone();
      folded.setAttribute('position', packed);
      folded.computeBoundingBox();
      folded.computeVertexNormals();
      geo.morphAttributes.position = [packed];
      geo.morphAttributes.normal = [folded.getAttribute('normal')];
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
        color, map: metal ? null : weave, roughness: metal ? .62 : .96,
        metalness: metal ? .56 : 0, side: THREE.DoubleSide
      }));
      m.castShadow = m.receiveShadow = true;
      group.addPanel(m, geo.boundingBox!, folded.boundingBox!);
      folded.dispose();
      meshes.push(m);
    };
    const y0 = .071 - clothY, y1 = eave - clothY;
    const sag = (u: number, v: number) => .006 * Math.sin(Math.PI * v) * Math.sin(6 * Math.PI * u) + .004 * Math.sin(3 * Math.PI * v) * Math.sin(Math.PI * u);
    hang([clothGrid(32, 25, (u, v) => [(u - .5) * .732, y0 + (y1 - y0) * v, -.246 + sag(u, v)]), cloth]);
    for (const s of signs) {
      hang([clothGrid(28, 24, (u, v) => [s * (.365 + sag(u, v)), y0 + (y1 - y0 + .101 * (1 - Math.abs(u * 2 - 1))) * v, (u - .5) * .496]), cloth]);
      hang([clothGrid(20, 10, (u, v) => [(u - .5) * .738, ridge - clothY + .003 - (ridge - eave) * v - .005 * Math.sin(Math.PI * u) * Math.sin(Math.PI * v), s * .249 * v]), cloth]);
      hang([clothGrid(5, 24, (u, v) => [s * (.310 + .059 * u), y0 + (y1 - y0) * v, frontZ + .3 * sag(u, v)]), cloth]);
      hang([clothGrid(3, 24, (u, v) => [s * (.305 + .009 * u), y0 + (y1 - y0) * v, frontZ + .001]), zip]);
      hang(pipe([s * .365, y0, -.246], [s * .365, y1, -.246], .0026, hem));
      hang(pipe([s * .365, y1, -.246], [s * .365, ridge - clothY, 0], .0026, hem));
      hang(pipe([s * .365, ridge - clothY, 0], [s * .365, y1, .248], .0026, hem));
      hang(box(.007, .020, .003, nickel, [s * .310, rollY - clothY - .016, frontZ + .003]));
    }
    hang([clothGrid(32, 7, (u, v) => [(u - .5) * .73, rollY - clothY + (eave - rollY) * v, frontZ + .004 * Math.sin(u * 5 * Math.PI) * v]), cloth]);
    hang([cylinder(.029, .612, 36).rotateZ(q).translate(0, rollY - clothY, frontZ - .013), cloth]);
    for (const s of signs) {
      const spiral = Array.from({ length: 57 }, (_, i) => { const a = i * .24, r = .008 + i * .00035; return new THREE.Vector3(s * .307, rollY - clothY + r * Math.sin(a), frontZ - .013 + r * Math.cos(a)); });
      hang([new THREE.TubeGeometry(new THREE.CatmullRomCurve3(spiral), 56, .0012, 6, false), hem]);
    }
    return finalizeBuiltPart(id, { group, meshes, edges }, false);
  }, [.63, .046, .42]);
cover.unpackRot = [q, 0, 0];
const ties = signs.map(x => part('J', 'door-tie-' + x, '卷门固定带', 'hardware', 'shelf-pin', [.014, .065, .065], '聚酯织带',
  [x * .161, rollY, frontZ - .013], [x * .07, .065, .17], () => [
    [annulus(.031, .0285, .014).rotateZ(q), hem], box(.014, .015, .004, poly, [0, -.006, .030])
  ]));
const clips = corners.map(([x, z]) => part('K', 'hem-clip-' + x + '-' + z, '罩角扣带', 'hardware', 'shelf-pin', [.018, .038, .019], '聚酯织带与塑料扣',
  [x * .359, .075, z * .245], [x * .09, -.043, z * .12], () => [box(.013, .036, .003, hem), box(.018, .012, .009, poly, [0, -.010, 0])]));
stage('放好四个三通角座',
  '按长方形排开角座，水平管口指向相邻角。', '收拢四个角座。', feet, 'snap',
  '让四个平脚都贴住地面。', 'shelf-pin', true);
stage('接入两根底框长管',
  '先连接左右角座，再让前后长边保持平行。', '水平退出底框长管。', longRails, 'slide-track',
  '管端须推到角座止口。', 'shelf-pin', true);
stage('闭合底框短边',
  '从两侧装入短管，压实四角。', '拉开短边接头后取下短管。', shortRails, 'click-latch',
  '两条对角线应等长。', 'shelf-pin', true);
stage('铺入防水底垫',
  '把折起的裙边贴住底框内侧。', '提起裙边取出底垫。', [mat], 'snap',
  '先摊平底垫再向四角整理。', 'shelf-pin', true, 'protect');
stage('插接四根立管',
  '接合上下管节，将四根完整立管压入角座。', '托住每根立管，按下弹扣并分开接头。', poles, 'click-latch',
  '确认弹扣露出，再放开立管。', 'shelf-pin', true);
stage('扣合两端屋脊支架',
  '让弓形架跨在同侧前后立管上。', '双手向上抬起屋脊架。', bows, 'click-latch',
  '两侧脊顶应位于同一高度。', 'shelf-pin', true);
stage('扣入吊杆悬挂座',
  '将两只悬挂座固定于屋脊下端，圆孔相对。', '解开悬挂座上端。', sockets, 'click-latch',
  '圆孔轴线须水平。', 'shelf-pin', true);
stage('穿入挂衣横杆',
  '把横杆两端穿过悬挂座，轻压确认已承托。', '托住横杆并水平抽出。', [rail], 'slide-track',
  '两端均进入圆孔后再挂衣。', 'shelf-pin', true);
stage('罩上织物外套',
  '展开折叠外罩，从脊顶向下套，双拉链朝前。', '松开罩角后向上揭开外罩。', [cover], 'slide-track',
  '两人各提一角，避免布料钩住杆端。', 'shelf-pin', true, 'two-people');
stage('卷起门帘并扣住固定带',
  '沿两侧拉开拉链，向上卷紧门帘后扣上两根织带。', '先托住布卷，再松开固定带。', ties, 'click-latch',
  '两条织带各托住布卷一端。', 'shelf-pin', true);
stage('锁住四个罩角',
  '拉平罩角，将底部扣带套回四个角座。', '由四角松开扣带。', clips, 'click-latch',
  '保持两条前拉链竖直，布面无需绷紧。', 'shelf-pin', true);

export const vukuModel: FurnitureModelDefinition = kit.finish({
  id, series: 'VUKU', cnName: '乌库 衣柜', articleNumber: '103.393.31', category: 'storage', categoryLabel: '储物',
  dimensions: '74 × 51 × 149 cm', subtitle: '帐篷式织物衣柜', materialSummary: '插接钢管、聚酯织物与防水底垫', difficulty: '轻松', estimatedMinutes: 20,
  tagline: '屋脊下悬一根挂衣杆，双拉链门可以向上卷起，收在两条织带里。', swatchHex: '#efeee6', floorRingRadius: Math.hypot(width, depth) / 2 + .12,
  defaultCameraPos: [height * .95, height * .72, height * 1.65], defaultCameraTarget: [0, height / 2, 0],
  heroCameraPos: [height * .75, height * .66, height * 1.57], heroCameraTarget: [0, height / 2, 0],
});
const prep = vukuModel.prepGuide!;
prep.floorSpace = '约 2.4 × 2.8 m 的平整地面'; prep.people = '一人组框，两人套罩更方便';
prep.unpackCameraTarget = [0, 0, (rowZ + rowDepth - .80) / 2];
prep.unpackCameraPos = [0, Math.max(3.6, (rowZ + rowDepth + .80) * 1.5), prep.unpackCameraTarget[2] + 1.15];
prep.tools = [{ id: 'mat', name: '地垫', iconKind: 'blanket', required: false, workaround: '可将包装纸板展开，保护外罩与底垫。' }];
