import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { createCamLockGroup, createDowelGroup, createStudioMaterialPalette, finalizeBuiltPart, type StudioMaterialPalette } from '../three/materials';
import { buildPanelPart, createPanelGeometry, rectangularOutline, type PanelBore } from './panelGeometry';
import type { BuildTask, BuiltPartObject, FurnitureModelDefinition, PartPose, PartSpec, PrepGuide, StepNeedItem, StepSpec, UnpackChecklistItem, Vec3 } from '../types/furniture';

const W = .8, H = 2.02, D = .28, thickness = .018, half = thickness / 2;
const inside = W / 2 - thickness;
const levels = { A: H - half, B: 1.0415, C: .072, D: .0315 };
const backZ = -.137, backT = .003, grooveFront = backZ + backT / 2 + .0003;
const backBottom = levels.C + half - .0045, backTop = levels.A - half + .0045;
const signs = [-1, 1] as const;
type Sign = typeof signs[number];
type Code = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G';
type Fastener = 'dowel' | 'cam-bolt' | 'cam-lock' | 'nail' | 'wall-bracket' | 'washer' | 'screw' | 'shelf-pin';
const zero: Vec3 = [0, 0, 0];
const halfTurn = Math.PI, quarter = Math.PI / 2;
type Entry = { spec: PartSpec; make: (p: StudioMaterialPalette) => BuiltPartObject };
type Catalogue = Record<string, [name: string, spec: string, icon: string]>;
const boardInfo = {
  A: ['顶板', '77 × 27 × 2 cm', 'panel-wide'], B: ['固定中层板', '77 × 27 × 2 cm', 'panel-wide'],
  C: ['底板', '77 × 27 × 2 cm', 'panel-wide'], D: ['内缩踢脚板', '77 × 6 × 2 cm', 'plinth'],
  E: ['高侧板', '202 × 28 × 2 cm', 'panel-tall'], F: ['折叠式薄背板', '202 × 78 cm', 'back-panel'],
  G: ['活动搁板', '77 × 26 × 2 cm', 'panel-wide'],
} satisfies Catalogue;
const hardwareInfo = {
  dowel: ['木销', '8 × 30 mm', 'dowel'], 'cam-bolt': ['偏心螺杆', '34 mm', 'cam-bolt'],
  'cam-lock': ['偏心轮', 'Ø 15 mm', 'cam-lock'], nail: ['背板钉', '1.6 × 20 mm', 'nail'],
  'wall-bracket': ['L 型防倾倒角码', '30 × 30 × 18 mm', 'wall-bracket'],
  washer: ['垫片', 'Ø 16 mm', 'washer'], screw: ['角码固定螺丝', '3.5 × 14 mm', 'screw'],
  'shelf-pin': ['层板托钉', 'Ø 5 mm', 'shelf-pin'],
} satisfies Catalogue;

const entries: Entry[] = [];
const groups = new Map<Code | Fastener, PartSpec[]>();
const owners = new Map<string, PartSpec>();
const holes = new Map<string, PanelBore[]>();
function register(key: Code | Fastener, suffix: string, pos: Vec3, rot: Vec3, step: number,
  make: (p: StudioMaterialPalette, id: string) => BuiltPartObject, options: Partial<PartSpec> = {}) {
  const isBoard = key in boardInfo;
  const [name, detail, icon] = isBoard ? boardInfo[key as Code] : hardwareInfo[key as Fastener];
  const id = 'billy-' + suffix;
  const spec: PartSpec = {
    id, name, enName: suffix.replace(/-/g, ' '), category: isBoard ? 'panel' : 'hardware',
    material: isBoard ? (key === 'F' ? '暖米色纤维板' : '暖白饰面板') : key === 'dowel' ? '实木' : '镀锌钢',
    dimensions: detail, specDetail: detail, partCode: isBoard ? key : undefined, iconKind: icon,
    stepIndex: step, assembledPos: pos, assembledRot: rot, approachOffset: [0, .08, 0], explodeOffset: [0, .15, .13],
    tip: '', disassembleTip: '', ...options,
  };
  entries.push({ spec, make: p => make(p, id) });
  const list = groups.get(key) ?? [];
  list.push(spec); groups.set(key, list);
  return spec;
}
function board(key: Code, suffix: string, pos: Vec3, step: number, geometry: (bores: PanelBore[]) => THREE.BufferGeometry,
  options: Partial<PartSpec> = {}) {
  const bores: PanelBore[] = [];
  const spec = register(key, suffix, pos, zero, step, (p, id) => {
    return buildPanelPart(id, geometry(bores), p.matteWhite, p.edge);
  }, options);
  holes.set(spec.id, bores);
  return spec;
}

// Rear rebates are open to the back, so the folded board can be laid in face-down.
function rebate(inner: Sign): [number, number][] {
  const profile: [number, number][] = [[-half, -D / 2], [half - .0055, -D / 2], [half - .0055, grooveFront],
  [half, grooveFront], [half, D / 2], [-half, D / 2]];
  return inner === 1 ? profile : profile.map(([x, z]): [number, number] => [-x, z]).reverse();
}
const panelRotation = new THREE.Euler(0, 0, quarter);
const A = board('A', 'top', [0, levels.A, 0], 0, h => createPanelGeometry(rebate(-1), inside * 2, h, { rotation: panelRotation }), { explodeOffset: [0, .22, 0] });
const B = board('B', 'fixed', [0, levels.B, 0], 0, h => createPanelGeometry(rectangularOutline(inside * 2, .27), thickness, h), { explodeOffset: [0, 0, 0] });
const C = board('C', 'bottom', [0, levels.C, 0], 0, h => createPanelGeometry(rebate(1), inside * 2, h, { rotation: panelRotation }), { explodeOffset: [0, -.14, 0] });
const kickZ = .104;
const kick = board('D', 'kick', [0, levels.D, kickZ], 0, h => createPanelGeometry(rectangularOutline(inside * 2, thickness), 2 * levels.D, h), { explodeOffset: [0, -.18, .16] });

const sideBoards = signs.map(side => board('E', side < 0 ? 'left' : 'right', [side * (inside + half), H / 2, 0], 1, bores => {
  const relief = .055, setback = .025;
  const inward: Sign = side < 0 ? 1 : -1;
  const lowY = (relief - H) / 2;
  const shifted = (h: PanelBore, y: number, z: number): PanelBore => ({
    ...h, mouth: [h.mouth[0], h.mouth[1] - y, h.mouth[2] - z],
  });
  const upper = createPanelGeometry(rebate(inward), H - relief, bores.filter(b => b.mouth[1] >= relief - H / 2)
    .map(b => shifted(b, relief / 2, 0))).translate(0, relief / 2, 0);
  const lower = createPanelGeometry(rectangularOutline(thickness, D - setback), relief, bores.filter(b => b.mouth[1] < relief - H / 2)
    .map(b => shifted(b, lowY, setback / 2))).translate(0, lowY, setback / 2);
  const joined = mergeGeometries([upper, lower]);
  upper.dispose(); lower.dispose();
  return joined;
}, { explodeOffset: [side * .26, 0, 0] }));
const backHeight = backTop - backBottom, backWidth = inside * 2 + .009;
// The Parts tray supplies a local X quarter-turn. During assembly the back stays
// in cabinet coordinates, even when the parent stage turns the cabinet face-down.
class HingedBack extends THREE.Group {
  readonly hinge = new THREE.Group();
  private setFold() {
    const foldT = Math.max(0, Math.min(1, Math.abs(this.rotation.x) / quarter));
    this.hinge.rotation.y = foldT * Math.PI;
  }
  override updateMatrixWorld(force?: boolean) {
    this.setFold();
    super.updateMatrixWorld(force);
  }
  override updateWorldMatrix(parents: boolean, children: boolean) {
    this.setFold();
    super.updateWorldMatrix(parents, children);
  }
}
const backBores: PanelBore[] = [];
const F = register('F', 'back', [0, (backTop + backBottom) / 2, backZ], zero, 6, (p, id) => {
  const mat = p.matteWarmGrey.clone();
  mat.color.setHex(0xe7decb);
  const group = new HingedBack();
  group.hinge.position.z = -backT / 2;
  group.add(group.hinge);
  const meshes: THREE.Mesh[] = [], edges: THREE.LineSegments[] = [];
  for (const side of signs) {
    const outline: [number, number][] = [[0, -backT / 2], [backWidth / 2, -backT / 2],
    [backWidth / 2, backT / 2], [.0014, backT / 2], [0, backT / 2 - .0007]];
    if (side < 0) { outline.forEach(pt => { pt[0] = -pt[0]; }); outline.reverse(); }
    const geo = createPanelGeometry(outline, backHeight, backBores.filter(b => Math.sign(b.mouth[0]) === side));
    const leaf = buildPanelPart(id, geo, mat, p.edge);
    if (side > 0) { leaf.group.position.z = backT / 2; group.hinge.add(leaf.group); }
    else group.add(leaf.group);
    meshes.push(...leaf.meshes); edges.push(...leaf.edges);
  }
  mat.dispose();
  return finalizeBuiltPart(id, { group, meshes, edges }, true);
}, { explodeOffset: [0, 0, -.26] });
holes.set(F.id, backBores);
const pegRows = Array.from({ length: 59 }, (_, i) => .128 + i * .032);
const shelfYs = [8, 18, 38, 48].map(i => pegRows[i]);
const shelves = shelfYs.map((y, i) => board('G', 'shelf-' + (i + 1), [0, y + .0025 + half, .007], 9,
  () => new THREE.BoxGeometry(inside * 2 - .002, thickness, .256),
  { explodeOffset: [0, (i - 1.5) * .02, .22] }));
function drill(owner: PartSpec, world: Vec3, axis: PanelBore['axis'], side: Sign, radius: number, reach: number) {
  const mouth = world.map((v, i) => v - owner.assembledPos[i]) as Vec3;
  holes.get(owner.id)!.push({ mouth, axis, side, profile: [[0, radius], [reach, radius], [reach, 0]] });
}
function shortDrill(owner: PartSpec, world: Vec3, axis: PanelBore['axis'], side: Sign, r: number) {
  holes.get(owner.id)!.push({ mouth: world.map((v, i) => v - owner.assembledPos[i]) as Vec3, axis, side, profile: [[0, r]] });
}
function turned(profile: [number, number][], n = 12) {
  return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), n);
}
function ring(outer: number, inner: number, t: number) {
  const shape = new THREE.Shape(), hole = new THREE.Path();
  shape.absarc(0, 0, outer, 0, 2 * Math.PI, false); hole.absarc(0, 0, inner, 0, 2 * Math.PI, true); shape.holes.push(hole);
  return new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false, curveSegments: 8 }).rotateX(-quarter).translate(0, -t / 2, 0);
}
function metalPart(id: string, geo: THREE.BufferGeometry, p: StudioMaterialPalette) {
  return buildPanelPart(id, geo, p.metal, p.edge, false);
}
/** Open cross recess with a recessed metal floor, on the exposed end of a turned shaft. */
function drivenFastener(id: string, p: StudioMaterialPalette, profile: [number, number][], faceY: number, face: Sign, r: number) {
  const depth = .00065, shape = new THREE.Shape(), slot = new THREE.Path();
  shape.absarc(0, 0, r, 0, 2 * Math.PI, false);
  const a = r * .16, b = r * .63;
  const points = [[-a, b], [a, b], [a, a], [b, a], [b, -a], [a, -a], [a, -b], [-a, -b], [-a, -a], [-b, -a], [-b, a], [-a, a]];
  points.forEach(([x, y], i) => i === 0 ? slot.moveTo(x, y) : slot.lineTo(x, y));
  slot.closePath(); shape.holes.push(slot);
  const head = new THREE.ExtrudeGeometry(shape, { depth, curveSegments: 8, bevelEnabled: false })
    .rotateX(-face * quarter).translate(0, faceY - face * depth, 0);
  const shaft = turned(profile);
  const cap = mergeVertices(head, .000001);
  const geo = mergeGeometries([shaft, cap]);
  shaft.dispose(); head.dispose(); cap.dispose();
  const result = metalPart(id, geo, p);
  return result;
}
function hardware(key: Fastener, suffix: string, owner: PartSpec, pos: Vec3, rot: Vec3, step: number,
  make: (p: StudioMaterialPalette, id: string) => BuiltPartObject, extra: Partial<PartSpec> = {}) {
  const spec = register(key, suffix, pos, rot, step, make, { trayGroup: key, ...extra });
  owners.set(spec.id, owner);
  return spec;
}
const ad = [A, B, C, kick];
for (const [i, boardPart] of ad.entries()) {
  const boardEy = boardPart.explodeOffset[1];
  const boardEz = boardPart.explodeOffset[2];
  for (const [j, side] of signs.entries()) {
    const sidePart = sideBoards[j], inward = -side as Sign;
    for (const [k, end] of signs.entries()) {
      // The narrow vertical plinth receives two dowels one above the other.
      const y = boardPart.assembledPos[1] + (boardPart === kick ? end * .016 : 0);
      const z = boardPart === kick ? kickZ : end * .104;
      const joint: Vec3 = [side * inside, y, z];
      drill(boardPart, joint, 'x', side, .00415, .0155);
      drill(sidePart, joint, 'x', inward, .00415, .0155);
      hardware('dowel', `dowel-${i}-${j}-${k}`, boardPart, joint, [0, 0, side * quarter], 0,
        (p, id) => finalizeBuiltPart(id, createDowelGroup(p.dowel, p.edge, .030, .004), false, true),
        { ikeaCode: '#101350', approachOffset: [side * .055, 0, 0], explodeOffset: [side * .12, boardEy, boardEz] });
      if (boardPart === kick) continue;
      const boltZ = end * .063;
      // The shoulder sits on the gable; 10 mm threads in, 24 mm enters the shelf.
      const seat: Vec3 = [side * inside, y, boltZ];
      drill(sidePart, seat, 'x', inward, .0031, .0105);
      drill(boardPart, seat, 'x', side, .0037, .025);
      hardware('cam-bolt', `bolt-${i}-${j}-${k}`, sidePart, seat, [0, 0, side * quarter], 1,
        (p, id) => drivenFastener(id, p, [[0, -.010], [.0024, -.010], [.003, -.008], [.0025, -.007], [.003, -.006],
        [.0025, -.005], [.003, -.004], [.0025, -.003], [.003, -.002], [.0034, 0], [.0028, .002], [.0028, .016],
        [.0018, .018], [.0018, .021], [.0033, .021], [.0033, .02335], [0, .02335]], .024, 1, .0033),
        { ikeaCode: '#118331', screwAxis: 'y', approachOffset: [inward * .065, 0, 0], explodeOffset: [side * .17, boardEy, 0] });
      const camFace: Sign = boardPart === C ? 1 : -1;
      const camPos: Vec3 = [side * (inside - .0215), y + camFace * half, boltZ];
      drill(boardPart, camPos, 'y', camFace, .0076, .013);
      const step = side === 1 ? 5 : boardPart === A ? 4 : 3;
      hardware('cam-lock', `lock-${i}-${j}-${k}`, boardPart, camPos, [camFace === 1 ? 0 : halfTurn, 0, 0], step,
        (p, id) => {
          const cam = createCamLockGroup(p.metal, p.socket, p.edge, .0075);
          // The reference arrow at -Z points along the connecting bolt.
          cam.group.children.forEach(obj => {
            obj.position.y *= 1.53;
            obj.scale.y *= 1.53;
            obj.rotateY(-side * quarter);
          });
          return finalizeBuiltPart(id, cam, false);
        }, { ikeaCode: '#119030', screwAxis: 'y', approachOffset: [0, camFace * .065, 0], explodeOffset: [0, boardPart === C ? .035 : boardEy + camFace * .07, 0] });
    }
  }
}
const pinZs = [-.092, .092];
for (const [j, side] of signs.entries()) {
  const sidePart = sideBoards[j];
  for (const y of pegRows) for (const z of pinZs) drill(sidePart, [side * inside, y, z], 'x', -side as Sign, .00265, .0085);
  for (const [i, y] of shelfYs.entries()) for (const [k, z] of pinZs.entries()) {
    hardware('shelf-pin', `peg-${i}-${j}-${k}`, sidePart, [side * inside, y, z], [0, 0, side * quarter], 8,
      (p, id) => metalPart(id, turned([[0, -.008], [.0023, -.008], [.0025, -.007], [.0025, .007], [.002, .008], [0, .008]]), p),
      { approachOffset: [-side * .045, 0, 0], explodeOffset: [side * .15, 0, 0] });
  }
}

const nailSites: [number, number][] = [];
for (let i = 0; i < 5; i++) nailSites.push([-.31 + i * .155, backTop - .002]);
for (const side of signs) for (let i = 0; i < 5; i++) nailSites.push([side * (inside + .0025), .2 + i * .413]);
for (const x of [-.25, 0, .25]) nailSites.push([x, levels.B]);
for (const [i, [x, y]] of nailSites.entries()) {
  hardware('nail', 'nail-' + i, F, [x, y, backZ - backT / 2], [quarter, 0, 0], 6, (p, id) =>
    metalPart(id, turned([[0, -.0008], [.0017, -.0008], [.0019, -.0004], [.0019, 0], [.0008, 0],
    [.0008, .0175], [0, .0192]], 10), p), { approachOffset: [0, 0, -.06], explodeOffset: [0, 0, -.32] });
}

const bracketT = .0016, topUnder = levels.A - half, bracketBack = backZ + backT / 2;
function perforatedLeaf(w: number, h: number, r: number) {
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2, -h / 2); shape.lineTo(w / 2, -h / 2); shape.lineTo(w / 2, h / 2); shape.lineTo(-w / 2, h / 2); shape.closePath();
  const hole = new THREE.Path(); hole.absarc(0, 0, r, 0, 2 * Math.PI, true); shape.holes.push(hole);
  return new THREE.ExtrudeGeometry(shape, { depth: bracketT, bevelEnabled: false, curveSegments: 8 });
}
for (const [i, side] of signs.entries()) {
  const x = side * .342, screwZ = bracketBack + .015;
  const bracket = hardware('wall-bracket', 'bracket-' + i, A, [x, topUnder, bracketBack], zero, 7, (p, id) => {
    const top = perforatedLeaf(.018, .030, .0023).rotateX(quarter).translate(0, 0, .015);
    const rear = perforatedLeaf(.018, .030 - bracketT, .0035).translate(0, -(.030 + bracketT) / 2, 0);
    const shape = mergeGeometries([top, rear]); top.dispose(); rear.dispose();
    return metalPart(id, shape, p);
  }, { explodeOffset: [side * .04, .26, -.08] });
  const boltY = topUnder - bracketT - .001;
  hardware('washer', 'washer-top-' + i, bracket, [x, topUnder - bracketT - .0005, screwZ], zero, 7,
    (p, id) => metalPart(id, ring(.008, .0021, .001), p), { explodeOffset: [side * .04, .23, -.06] });
  const wallY = topUnder - (.030 + bracketT) / 2;
  hardware('washer', 'washer-wall-' + i, bracket, [x, wallY, bracketBack + bracketT + .0005], [quarter, 0, 0], 7,
    (p, id) => metalPart(id, ring(.008, .0036, .001), p), { explodeOffset: [side * .04, .26, -.12] });
  for (const face of signs) shortDrill(F, [x, wallY, backZ + face * backT / 2], 'z', face, .0036);
  drill(A, [x, topUnder, screwZ], 'y', -1, .00185, .014);
  hardware('screw', 'bracket-screw-' + i, bracket, [x, boltY, screwZ], zero, 7, (p, id) =>
    drivenFastener(id, p, [[0, -.00115], [.0034, -.00115], [.0034, -.0007], [.002, 0], [.00175, 0], [.00175, .012], [0, .014]], -.0018, -1, .0034),
    { screwAxis: 'y', approachOffset: [0, -.05, 0], explodeOffset: [side * .04, .20, -.06] });
}

const list = (key: Code | Fastener) => groups.get(key)!;
const ids = (ps: PartSpec[]) => ps.map(p => p.id);
const parts = entries.map(e => e.spec);
const tools: PrepGuide['tools'] = [
  {
    id: 'phillips', name: '十字螺丝刀', iconKind: 'screwdriver', required: true,
    workaround: '普通家用 PH2 十字螺丝刀即可，不要用电动起子高速硬拧偏心轮，以免崩牙。'
  },
  {
    id: 'hammer', name: '铁锤或橡胶槌', iconKind: 'hammer', required: true,
    workaround: '没有锤子时，可垫一本厚杂志用重物手柄轻敲木销，钉背板时仍建议用普通小铁锤。'
  },
  {
    id: 'cardboard', name: '铺地纸箱/软垫', iconKind: 'panel-wide', required: false,
    workaround: '直接把拆开的宜家外包装瓦楞纸箱摊平在地上即可，既护地板又护板面。'
  },
];
const checklist: UnpackChecklistItem[] = (Object.keys({ ...boardInfo, ...hardwareInfo }) as (Code | Fastener)[]).map(key => {
  const members = list(key), first = members[0];
  return {
    id: key, code: first.partCode, name: first.name, spec: first.specDetail!, qty: members.length,
    iconKind: first.iconKind!, partIds: ids(members), isHardware: first.category === 'hardware'
  };
});
function pose(pos: Vec3, rot: Vec3 = zero): PartPose { return { pos, rot }; }
function matrix(p: PartPose) {
  return new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...p.rot)).setPosition(...p.pos);
}
function readPose(m: THREE.Matrix4): PartPose {
  const e = new THREE.Euler().setFromRotationMatrix(m);
  return pose(new THREE.Vector3().setFromMatrixPosition(m).toArray(), [e.x, e.y, e.z]);
}
function assembled(p: PartSpec) { return pose(p.assembledPos, p.assembledRot); }
function faceUp(side: Sign): Vec3 {
  const e = new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().makeBasis(
    new THREE.Vector3(0, -side, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(-side, 0, 0)));
  return [e.x, e.y, e.z];
}
function unpack(p: PartSpec, pos: Vec3, rot: Vec3 = zero) { p.unpackPos = pos; p.unpackRot = rot; }
for (const [i, p] of sideBoards.entries()) unpack(p, [-1.35 + i * .316, half, 0], faceUp(signs[i]));
for (const [i, p] of ad.entries()) unpack(p, [-.475, half, -.76 + i * .34], p === kick ? [quarter, 0, 0] : zero);
unpack(F, [.328 + backWidth / 4, backT / 2, 0], [quarter, 0, 0]);
for (const [i, p] of shelves.entries()) unpack(p, [1.14, half, -.77 + i * .31]);
for (const [i, key] of (Object.keys(hardwareInfo) as Fastener[]).entries()) {
  for (const [j, p] of list(key).entries()) {
    // Long fittings lie horizontally inside eight separate inventory lanes.
    const r = key === 'dowel' ? .004 : key === 'cam-bolt' ? .0034 : key === 'nail' ? .0019 : key === 'shelf-pin' ? .0025 : .0035;
    const x = -.83 + (i % 4) * .195 + (j % 4) * .042;
    const z = .42 + Math.floor(i / 4) * .26 + Math.floor(j / 4) * .043;
    if (key === 'wall-bracket') unpack(p, [x, .030, z]);
    else if (key === 'washer') unpack(p, [x, .0005, z]);
    else if (key === 'cam-lock') unpack(p, [x, .0075 * 1.04 * 1.53, z]);
    else unpack(p, [x, r, z], [quarter, 0, 0]);
  }
}

const upright = pose(zero);
const sideDown = pose([H / 2, W / 2, 0], [0, 0, quarter]);
const faceDown = pose([0, D / 2, -H / 2], [quarter, 0, 0]);
type Overrides = Record<string, PartPose>;
// Move the owner and its installed hardware as a rigid subassembly. Store poses
// in stage-local coordinates, including the insertion direction used by build.
function placeFamily(output: Overrides, owner: PartSpec, world: PartPose, stage: PartPose, step: number) {
  const transform = matrix(stage).invert().multiply(matrix(world)).multiply(matrix(assembled(owner)).invert());
  for (const p of parts) {
    if (p !== owner && (owners.get(p.id) !== owner || p.stepIndex > step)) continue;
    const placement = readPose(transform.clone().multiply(matrix(assembled(p))));
    const approach = new THREE.Vector3(...p.approachOffset).applyMatrix3(new THREE.Matrix3().setFromMatrix4(transform));
    output[p.id] = { ...placement, approachOffset: p === owner ? [0, 0, 0] : approach.toArray() };
  }
}
const prep: Overrides = {}, screwPrep: Overrides = {};
for (const [i, p] of ad.entries()) {
  const lay = pose([.38, half, -.53 + i * .34], p === kick ? [quarter, 0, 0] : zero);
  placeFamily(prep, p, lay, upright, 0); placeFamily(screwPrep, p, lay, upright, 1);
}
for (const [i, p] of sideBoards.entries()) placeFamily(screwPrep, p, pose([-.66 + i * .33, half, 0], faceUp(signs[i])), upright, 1);
function lyingStep(index: number): Overrides {
  const result: Overrides = {};
  if (index < 4) placeFamily(result, A, pose([.55, half, .52]), sideDown, index);
  if (index < 5) placeFamily(result, sideBoards[1], pose([0, half, -.48], [0, 0, -quarter]), sideDown, index);
  if (index === 2) result[sideBoards[0].id] = { ...assembled(sideBoards[0]), approachOffset: zero };
  const installing = index === 2 ? [kick, C, B] : index === 4 ? [A] : index === 5 ? [sideBoards[1]] : [];
  for (const p of installing) {
    result[p.id] = { ...assembled(p), approachOffset: [.14, 0, 0] };
    for (const fastener of parts.filter(f => owners.get(f.id) === p && f.stepIndex < index)) {
      result[fastener.id] = { ...assembled(fastener), approachOffset: [.14, 0, 0] };
    }
  }
  return result;
}
const buildTasks: BuildTask[] = [];
function task(step: number, key: string, ps: PartSpec[], interaction: BuildTask['interaction'], label: string, hint: string) {
  buildTasks.push({
    id: 'billy-' + key, label, sublabel: hint, primaryPartId: ps[0].id, partIds: ids(ps),
    guideStepIndex: step, interaction, needsAlignment: interaction === 'snap' || interaction === 'slide-track',
    ...(interaction === 'tap-hammer' ? { tapCount: 3 } : {})
  });
}
const dowels = list('dowel'), bolts = list('cam-bolt'), locks = list('cam-lock'), nails = list('nail');
const brackets = list('wall-bracket'), washers = list('washer'), screws = list('screw'), pins = list('shelf-pin');
const locksAt = (n: number) => locks.filter(p => p.stepIndex === n);
task(0, 'tap-board-ends', dowels, 'tap-hammer', '敲入十六枚木销', '沿端孔轴线轻敲，每块板装四枚');
task(1, 'thread-gables', bolts, 'screw', '安装左右侧板螺杆', '垂直起牙，拧到肩部贴面');
task(2, 'lay-left', [sideBoards[0]], 'snap', '铺好左侧板', '让已装好的螺杆朝上');
for (const p of [kick, C, B]) task(2, 'seat-' + p.id, [p], 'snap', '插装' + p.name, '对齐端孔，双手平行下压');
task(3, 'lock-left', locksAt(3), 'cam-lock', '锁住底板与中板左端', '箭头先朝杆头，顺时针旋到止点');
task(4, 'seat-top', [A], 'snap', '插入顶板', '顶板背槽与侧板后沿齐平');
task(4, 'lock-top', locksAt(4), 'cam-lock', '锁住顶板左端', '分别旋紧前后两个偏心轮');
task(5, 'close-right', [sideBoards[1]], 'snap', '盖合右侧板', '两人扶好长板，依次对齐各个孔口');
task(5, 'lock-right', locksAt(5), 'cam-lock', '锁住右侧六处接头', '从底板开始逐对收紧');
task(6, 'lay-back', [F], 'slide-track', '铺入折叠背板', '展开中缝，使四边落进后槽');
task(6, 'nail-back', nails, 'tap-hammer', '钉牢背板', '顶边、两侧及中横板依次落钉');
task(7, 'fit-brackets', brackets, 'snap', '放入左右角码', '角码短边贴紧顶板下表面');
task(7, 'fit-washers', washers, 'snap', '对齐四片垫片', '每个角码的两个孔位各配一片');
task(7, 'fasten-brackets', screws, 'screw', '拧紧角码固定螺丝', '用十字起子固定柜体端');
task(8, 'insert-pins', pins, 'click-latch', '插入层板托钉', '按每层四枚分组，对准同一排孔');
for (const [i, p] of shelves.entries()) task(9, 'insert-shelf-' + i, [p], 'snap', '放入第 ' + (i + 1) + ' 块活动搁板', '托住前缘，缓缓放低至四个承托点');

function need(ps: PartSpec[]): StepNeedItem[] {
  const rows: StepNeedItem[] = [];
  for (const item of checklist) {
    const matches = ps.filter(p => item.partIds.includes(p.id));
    if (matches.length) rows.push({
      iconKind: item.iconKind, code: item.code, name: item.name, spec: item.spec,
      qty: String(matches.length), highlightPartIds: ids(matches)
    });
  }
  return rows;
}
const tool = (index: number): StepNeedItem => ({ iconKind: tools[index].iconKind, name: tools[index].name, qty: '1' });
function point(p: PartSpec, over: Overrides): Vec3 { return over[p.id]?.pos ?? p.assembledPos; }
function callout(p: PartSpec, text: string, over: Overrides, family: PartSpec[] = [p]) {
  return { id: p.id, text, pos: point(p, over), partIds: ids(family) };
}

// Fit projected extents of the actual staged parts, including prepped pieces set aside.
function boundsOf(p: PartSpec): Vec3 {
  switch (p.partCode) {
    case 'A': case 'C': return [2 * inside, thickness, D];
    case 'B': return [2 * inside, thickness, .27];
    case 'D': return [2 * inside, .063, thickness];
    case 'E': return [thickness, H, D];
    case 'F': return [backWidth, backHeight, backT];
    case 'G': return [2 * inside - .002, thickness, .256];
    default: return [.06, .06, .06]; // Includes the offset tips of shafts and bracket leaves.
  }
}
function frame(ps: PartSpec[], placement: (p: PartSpec) => PartPose, stage: PartPose, direction: Vec3) {
  const vertices: THREE.Vector3[] = [];
  for (const p of ps) {
    const dims = boundsOf(p), m = matrix(stage).multiply(matrix(placement(p)));
    for (const x of signs) for (const y of signs) for (const z of signs)
      vertices.push(new THREE.Vector3(x * dims[0] / 2, y * dims[1] / 2, z * dims[2] / 2).applyMatrix4(m));
  }
  const center = new THREE.Box3().setFromPoints(vertices).getCenter(new THREE.Vector3());
  const forward = new THREE.Vector3(...direction).normalize();
  const right = new THREE.Vector3(0, 1, 0).cross(forward).normalize(), up = forward.clone().cross(right);
  const aperture = Math.tan(THREE.MathUtils.degToRad(17.5)) * .80;
  let distance = 0;
  for (const v of vertices) {
    v.sub(center);
    distance = Math.max(distance, v.dot(forward) + Math.max(Math.abs(v.dot(up)), Math.abs(v.dot(right)) / .72) / aperture);
  }
  return { cameraPos: forward.multiplyScalar(distance).add(center).toArray(), cameraTarget: center.toArray() };
}
const unpackView = frame(parts, p => pose(p.unpackPos!, p.unpackRot!), upright, [.09, 2.8, 1]);
const prepGuide: PrepGuide = {
  tools, checklist, floorSpace: '3 × 2 米空地', people: '1–2 人（立起时建议两人）',
  notInBoxNote: '不含上墙用膨胀栓与墙钉，请按家中墙体（砖墙/石膏板/混凝土）另行选配。',
  unpackCameraPos: unpackView.cameraPos, unpackCameraTarget: unpackView.cameraTarget,
  unpackCallouts: (Object.keys(boardInfo) as Code[]).map(code => {
    const ps = list(code), p = ps[0], pos = [...p.unpackPos!] as Vec3; pos[1] += .04;
    if (code === 'F') pos[0] -= backWidth / 4;
    return { id: code, text: ps.length > 1 ? code + ' ' + ps.length + '×' : code, pos, partIds: ids(ps) };
  }),
};

const steps: StepSpec[] = [];
type GuideText = [title: string, description: string, tip: string, undoTitle: string, undoDescription: string, undoTip: string];
type Detail = Pick<StepSpec, 'hardwareBadge' | 'loupe' | 'caution' | 'callouts'>;
function guide(text: GuideText, active: PartSpec[], needs: StepNeedItem[], remaining: number, stage: PartPose, over: Overrides, detail: Detail = {}) {
  const index = steps.length;
  const [title, description, tip, disassembleTitle, disassembleDescription, disassembleTip] = text;
  const movingWithOwner = index >= 2 && index <= 5 ? parts.filter(p =>
    p.category === 'hardware' && p.stepIndex < index && active.includes(owners.get(p.id)!)
    && over[p.id]?.approachOffset?.[0] === .14) : [];
  const current = [...active, ...movingWithOwner];
  const visible = parts.filter(p => p.stepIndex <= index);
  // An explicit override table is the viewport's visibility list. Retain every
  // previously installed component, including its prepared pose when set aside.
  for (const p of visible) {
    if (!over[p.id] && !active.includes(p)) over[p.id] = assembled(p);
  }
  const camera = frame(visible, p => over[p.id] ?? assembled(p), stage,
    index < 2 ? [.35, 1.55, 1] : index < 7 ? [.48, 1.02, 1.45] : [.59, .26, 1]);
  steps.push({
    index, title, description, tip, disassembleTitle, disassembleDescription, disassembleTip,
    partIds: ids(current), stagePose: stage, partOverrides: over, needItems: needs, estimatedMinutesLeft: remaining,
    hardwareSummary: needs.filter(n => n.qty).map(n => n.name + ' × ' + n.qty).join(' · '), ...camera, ...detail
  });
}
const badge = (key: Fastener, count: number) => ({ iconKind: key, count });
guide(['敲入四块板的端部木销', '将 A、B、C、D 摊平，每块板的两端各装两枚木销。', '握住木销轻敲，露出约一半长度即可。',
  '收好板端木销', '手捏松动的木销，沿孔轴拔出后装袋。', '紧固的木销可以留在板内，搬运时包住凸出的端头。'],
  [...ad, ...dowels], [...need([...ad, ...dowels]), tool(1), tool(2)], 40, upright, prep, {
  hardwareBadge: badge('dowel', 16), loupe: { kind: 'dowel-tap', anchorPos: point(dowels[0], prep), caption: '板端木销留出约 15 mm' },
  caution: { icon: 'protect', text: '在地板铺上外箱纸板保护板面' }, callouts: ad.map(p => callout(p, p.partCode!, prep)),
});
guide(['给两块侧板装螺杆', '把两块 E 板的内面朝上，在顶、中、底三组孔位各拧入前后两颗螺杆。', '肩部刚贴饰面就停手，两侧各应露出六个杆头。',
  '从侧板退下螺杆', '将长板内面朝上放稳，用起子逆时针旋出连接杆。', '螺纹退出后用手提走，避免杆头划伤相邻板材。'],
  [...sideBoards, ...bolts], [...need([...sideBoards, ...bolts]), tool(0)], 35, upright, screwPrep, {
  hardwareBadge: badge('cam-bolt', 12), loupe: { kind: 'cam-bolt', anchorPos: point(bolts[0], screwPrep), caption: '螺肩贴住侧板内面' },
  callouts: [callout(sideBoards[0], 'E 2×', screwPrep, sideBoards)],
});
const onLeft = lyingStep(2);
guide(['以左侧板为底拼出柜身', '将左 E 板外面朝下，依次把踢脚板、底板和固定中层板垂直插到连接杆上。', '沿柜后看一眼，底板背槽应与左侧板后口相接。',
  '垂直提走三块横板', '一人扶稳左侧板，另一人逐块沿木销轴抬起中板、底板和踢脚板。', '先把卸下的板件平放，再拔下一块。'],
  [sideBoards[0], kick, C, B], need([sideBoards[0], kick, C, B, ...dowels.filter(p => owners.get(p.id) !== A && p.assembledPos[0] < 0),
  ...bolts.filter(p => p.assembledPos[0] < 0 && p.assembledPos[1] !== levels.A)]), 30, sideDown, onLeft, {
  callouts: [sideBoards[0], kick, C, B].map(p => callout(p, p.partCode!, onLeft)),
});
guide(['锁紧左端四个接头', '在底板和中板左端各放入两枚偏心轮。让箭头指向螺杆，再旋至止点。', '起子压在十字槽正中，约半圈即可锁住。',
  '释放底板和中板左端', '扶住两块横板，逆时针回转四枚锁轮，使杆头可以退出。', '偏心轮松开后若仍留在孔内，可先随板收存。'],
  locksAt(3), [...need([B, C, sideBoards[0], ...locksAt(3)]), tool(0)], 26, sideDown, lyingStep(3), {
  hardwareBadge: badge('cam-lock', 4), loupe: { kind: 'cam-lock', anchorPos: locksAt(3)[0].assembledPos },
  caution: { icon: 'align', text: '箭头朝向螺杆放入偏心轮，再顺时针拧紧至卡停' },
});
guide(['接上顶板', '将 A 板的后槽对齐左侧板后沿，压紧接缝后装入并旋紧两枚锁轮。', '用手托住顶板外端，直到两个杆头都已锁住。',
  '抬离顶板', '松开左端前后两枚锁轮，双手沿螺杆轴平行提起 A 板。', '把顶板放在纸板上，保护带背槽的薄边。'],
  [A, ...locksAt(4)], [...need([A, sideBoards[0], ...locksAt(4)]), tool(0)], 22, sideDown, lyingStep(4), {
  hardwareBadge: badge('cam-lock', 2), callouts: [callout(A, 'A', {})],
});
guide(['盖合右侧板', '两人托住右 E 板，令六颗螺杆、八枚木销同时对孔，平稳落合后锁紧六枚偏心轮。', '先检查四条接缝是否齐平，再交替收紧前后锁轮。',
  '打开右侧板', '柜体侧卧后，先释放右端六枚锁轮，再一起平抬整块侧板。', '长板离开木销前保持水平，避免撬坏端孔。'],
  [sideBoards[1], ...locksAt(5)], [...need([sideBoards[1], ...ad, ...bolts.filter(p => p.assembledPos[0] > 0), ...dowels.filter(p => p.assembledPos[0] > 0), ...locksAt(5)]), tool(0)], 18, sideDown, lyingStep(5), {
  hardwareBadge: badge('cam-lock', 6), caution: { icon: 'two-people', text: '下一步翻面与立起书架时建议两人配合' },
});
F.approachOffset = [0, 0, -.15];
guide(['翻面铺背板，校方后落钉', '两人将柜体正面朝下，展开 F 板铺进后槽。顶边五钉、两侧各五钉、中横板三钉。', '先定对角两点，再依次落钉；中间三钉须对准固定层板后缘。',
  '起钉取出薄背板', '将书架正面朝下垫好，在起钉器下垫薄木片，逐颗取出十八枚背钉。', '全部钉子收齐后再抬背板，沿原折痕合拢。'],
  [F, ...nails], [...need([F, A, B, ...sideBoards, ...nails]), tool(1), tool(2)], 12, faceDown, {}, {
  hardwareBadge: badge('nail', 18), loupe: { kind: 'back-nail', anchorPos: nails[0].assembledPos },
  callouts: [callout(F, 'F', {})], caution: { icon: 'align', text: '先量两道对角线确认柜身方正，再沿边线落钉' },
});
guide(['扶起柜体，装防倾倒角码', '两人扶起书架并靠墙定位。在顶板下方左右各装一个角码，配好垫片，拧紧柜体端的固定螺丝。', '墙端紧固件需与实际墙体匹配，完成上墙固定后再装搁板。',
  '解除上墙固定，放倒柜体', '一人始终扶住空柜，另一人解除墙端固定，再取下柜内角码和垫片。', '两人一起将柜体缓缓放倒，切勿拉扯顶板或背板。'],
  [...brackets, ...washers, ...screws], [...need([A, F, ...brackets, ...washers, ...screws]), tool(0)], 7, upright, {}, {
  hardwareBadge: badge('wall-bracket', 2), loupe: { kind: 'wall-bracket', anchorPos: brackets[0].assembledPos },
  caution: { icon: 'wall', text: '务必按墙体材质自备膨胀栓上墙固定，防止书架前倾' },
});
guide(['选好四层高度，插入托钉', '在左右侧板上选定四组孔位，每层的前后四孔分别插入一枚托钉。', '沿板边数排孔，核对四角在同一水平线上。',
  '拔下十六枚托钉', '取空所有活动搁板后，捏住托钉外端，从排孔水平拉出。', '按每层四枚分组收袋，下次可按原高度复装。'],
  pins, need([...sideBoards, ...pins]), 4, upright, {}, {
  hardwareBadge: badge('shelf-pin', 16), loupe: { kind: 'shelf-pin', anchorPos: pins[4].assembledPos },
});
guide(['安放四块活动搁板', '把 G 板逐层送进柜内，慢慢放到四个支点上。', '轻压每块板的四角，检查有无晃动。',
  '腾空并抽出活动搁板', '清空柜内物品，双手略抬板前缘，将四块搁板逐块向前抽出。', '在叠放的搁板之间垫纸，避免饰面相互摩擦。'],
  shelves, need([...shelves, ...pins]), 1, upright, {}, {
  callouts: [callout(shelves[0], 'G 4×', {}, shelves)],
});

for (const p of parts) {
  p.tip = steps[p.stepIndex].tip;
  p.disassembleTip = steps[p.stepIndex].disassembleTip!;
}
const frontView = frame(parts, assembled, upright, [.53, .22, 1]);
export const billyModel: FurnitureModelDefinition = {
  meta: {
    id: 'billy', series: 'BILLY', cnName: '毕利 书架', articleNumber: '005.220.47', category: 'shelf', categoryLabel: '书架与搁架',
    subtitle: '暖白六格 · 钉装背板演示版', dimensions: '80 × 28 × 202 cm', materialSummary: '白色饰面板、折叠纤维背板、镀锌钢五金',
    difficulty: '进阶', estimatedMinutes: 40, partCount: 11, hardwareCount: 82, swatchHex: '#F3F1EB', floorRingRadius: .56,
    tagline: '四块活动搁板沿排孔调高，固定中板与薄背板撑起两米高的柜身。',
    defaultCameraPos: frontView.cameraPos, defaultCameraTarget: frontView.cameraTarget,
    heroCameraPos: frontView.cameraPos, heroCameraTarget: frontView.cameraTarget
  },
  parts, steps, buildTasks, prepGuide,
  buildParts() {
    const palette = createStudioMaterialPalette();
    return new Map(entries.map(({ spec, make }) => [spec.id, make(palette)]));
  },
};
