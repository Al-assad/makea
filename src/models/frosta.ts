import * as T from 'three';
import { finalizeBuiltPart } from '../three/materials';
import type { BuildTask, FurnitureModelDefinition, PartSpec, PrepGuide, StepSpec, Vec3 } from '../types/furniture';

const zero: Vec3 = [0, 0, 0];
const pi = Math.PI;
const parts: PartSpec[] = [];
const steps: StepSpec[] = [];
const buildTasks: BuildTask[] = [];
type Draw = (geometry: T.BufferGeometry, material: T.MeshStandardMaterial, pos?: Vec3, rot?: Vec3) => void;
const builders = new Map<string, (draw: Draw) => void>();
const stock = new Map<string, PartSpec[]>();

function finish(color: number, roughness: number, metalness = 0) {
  return new T.MeshStandardMaterial({ color, roughness, metalness });
}

function part(code: string, id: string, category: PartSpec['category'], name: string, enName: string,
  dimensions: string, material: string, iconKind: string, pos: Vec3, rot: Vec3, explode: Vec3,
  unpackPos: Vec3, unpackRot: Vec3, make: (draw: Draw) => void) {
  const spec: PartSpec = {
    id, name, enName, partCode: code, category, dimensions, material, iconKind, assembledPos: pos,
    assembledRot: rot, explodeOffset: explode, unpackPos, unpackRot, approachOffset: [0, -.09, 0],
    specDetail: dimensions, stepIndex: -1, tip: '', disassembleTip: '',
    trayGroup: category === 'hardware' ? code : undefined,
  };
  parts.push(spec);
  builders.set(id, make);
  stock.set(code, [...stock.get(code) ?? [], spec]);
  return spec;
}

function buildParts() {
  return new Map(parts.map(p => {
    const group = new T.Group();
    const meshes: T.Mesh[] = [];
    const edges: T.LineSegments[] = [];
    builders.get(p.id)!((geo, mat, pos = zero, rot = zero) => {
      const mesh = new T.Mesh(geo, mat.clone());
      mesh.position.set(...pos);
      mesh.rotation.set(...rot);
      mesh.castShadow = mesh.receiveShadow = true;
      const edge = new T.LineSegments(new T.EdgesGeometry(geo, 35),
        new T.LineBasicMaterial({ color: 0x534332, transparent: true, opacity: .29 }));
      edge.position.copy(mesh.position);
      edge.rotation.copy(mesh.rotation);
      group.add(mesh, edge);
      meshes.push(mesh);
      edges.push(edge);
    });
    return [p.id, finalizeBuiltPart(p.id, { group, meshes, edges }, p.category === 'leg' || p.category === 'panel')];
  }));
}

function inventory() {
  return [...stock].map(([code, group]) => ({
    id: code, code, name: group[0].name, spec: group[0].dimensions, qty: group.length,
    iconKind: group[0].iconKind!, partIds: group.map(p => p.id), isHardware: group[0].category === 'hardware',
  }));
}

function stage(title: string, description: string, reverse: string, reverseTip: string, active: PartSpec[],
  upright: boolean, detail: Partial<StepSpec> = {}) {
  const index = steps.length;
  const ids = active.map(p => p.id);
  const needItems = inventory().flatMap(item => {
    const matches = item.partIds.filter(id => ids.includes(id));
    return matches.length ? [{ code: item.code, name: item.name, iconKind: item.iconKind, spec: item.spec,
      qty: String(matches.length), highlightPartIds: matches }] : [];
  });
  const first = active[0];
  const hardware = active.filter(p => p.category === 'hardware');
  const hardwareSummary = needItems.filter(n => stock.get(n.code)![0].category === 'hardware')
    .map(n => n.name + ' × ' + n.qty).join('、');
  steps.push({ index, title, description, tip: description, disassembleTitle: reverse,
    disassembleDescription: reverseTip, disassembleTip: reverseTip, partIds: ids, needItems, hardwareSummary,
    hardwareBadge: hardware.length ? { iconKind: hardware[0].iconKind!, count: hardware.length, label: hardwareSummary } : undefined,
    callouts: [{ id: first.id, text: first.partCode!, sub: first.name, pos: first.assembledPos, partIds: [first.id] }],
    stagePose: upright ? { pos: zero, rot: zero } : inverted,
    cameraPos: overview, cameraTarget: target, ...detail });
  active.forEach(p => {
    if (p.stepIndex < 0) Object.assign(p, { stepIndex: index, tip: description, disassembleTip: reverseTip });
  });
  return index;
}

function task(index: number, label: string, active: PartSpec[], interaction: BuildTask['interaction']) {
  buildTasks.push({ id: 'build-' + (buildTasks.length + 1), label, sublabel: steps[index].description,
    partIds: active.map(p => p.id), primaryPartId: active[0].id, interaction, guideStepIndex: index,
    needsAlignment: interaction === 'snap', hardwareHint: steps[index].hardwareSummary });
}

const target: Vec3 = [0, .23, 0];
const overview: Vec3 = [.67, .65, .82];
const inverted = { pos: [0, .45, 0] as Vec3, rot: [pi, 0, 0] as Vec3 };
const veneer = finish(0xe8cfa6, .65);
// A repeating, slightly wandering grain runs across the rotary-cut birch face.
const grain = new Uint8Array(128 * 128 * 4);
for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
  const phase = y * pi / 64 + .18 * Math.sin(x * pi / 64);
  const shade = 246 - Math.round(11 * Math.cos(phase * 7) ** 8 + 4 * Math.cos(phase * 17));
  grain.set([shade, shade, shade, 255], 4 * (128 * y + x));
}
const grainMap = new T.DataTexture(grain, 128, 128);
grainMap.wrapS = grainMap.wrapT = T.RepeatWrapping;
grainMap.repeat.set(2.5, 3.5);
grainMap.magFilter = T.LinearFilter;
grainMap.minFilter = T.LinearMipmapLinearFilter;
grainMap.generateMipmaps = true;
grainMap.needsUpdate = true;
veneer.map = grainMap;
const glueLine = finish(0xc39d71, .8);
const nickel = finish(0xa5a19b, .36, .75);
const slot = finish(0x433b33, .78);
const felt = finish(0x666157, .99);
const angles = [0, pi / 2, pi, 3 * pi / 2];
const holes = [[.040, 0], [.072, -.010], [.096, .010]];
const radial = (a: number, r: number, y: number, z = 0): Vec3 =>
  [Math.cos(a) * r + Math.sin(a) * z, y, -Math.sin(a) * r + Math.cos(a) * z];
function hole(shape: T.Shape, x: number, y: number, r: number) {
  const cut = new T.Path();
  cut.absarc(x, y, r, 0, 2 * pi, true);
  shape.holes.push(cut);
}
function ply(shape: T.Shape, thickness: number) {
  return new T.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false, curveSegments: 18 }).rotateX(-pi / 2);
}

const seat = part('A', 'seat', 'panel', '桦木圆凳面', 'Birch seat', 'Ø350 × 20 mm', '桦木胶合板',
  'panel', [0, .44, 0], zero, [0, .18, 0], [-.28, .011, 0], zero, draw => {
    for (let i = 0; i < 9; i++) {
      const shape = new T.Shape();
      shape.absarc(0, 0, .175 - (i === 0 || i === 8 ? .001 : 0), 0, pi * 2, false);
      if (i < 5) for (const a of angles) for (const [r, z] of holes) {
        const center = radial(a, r, 0, z);
        hole(shape, center[0], -center[2], .0022);
      }
      draw(ply(shape, .020 / 9), i % 2 ? glueLine : veneer, [0, -.010 + i * .020 / 9, 0]);
    }
    // Rounded rim blends the stepped edge of the exposed end grain into each face.
    for (const y of [-.009, .009]) draw(new T.TorusGeometry(.174, .001, 8, 96), veneer, [0, y, 0], [pi / 2, 0, 0]);
  });
seat.approachOffset = [0, -.08, 0];

// Each lamination follows the bend from the seat underside to the flared foot.
function drawLeg(draw: Draw) {
  const layers = 7, thick = .017 / layers;
  for (let i = 0; i < layers; i++) {
    const y = .4215 - .0085 + thick * i;
    const tongue = new T.Shape();
    tongue.moveTo(.025, -.017);
    tongue.quadraticCurveTo(.025, -.024, .032, -.024);
    tongue.lineTo(.112, -.024); tongue.lineTo(.112, .024); tongue.lineTo(.032, .024);
    tongue.quadraticCurveTo(.025, .024, .025, .017); tongue.closePath();
    holes.forEach(([r,z]) => hole(tongue, r, -z, .0029));
    const wood = i % 2 ? glueLine : veneer;
    draw(ply(tongue, thick), wood, [0, y, 0]);
    const bend = new T.Shape();
    const arcY = .3815, radius = y - arcY;
    bend.moveTo(.112, y);
    bend.absarc(.112, arcY, radius, pi / 2, 0, true);
    bend.lineTo(.112 + radius + .013, .003);
    bend.lineTo(.112 + radius + thick + .013, .003);
    bend.lineTo(.112 + radius + thick, arcY);
    bend.absarc(.112, arcY, radius + thick, 0, pi / 2, false);
    bend.closePath();
    draw(new T.ExtrudeGeometry(bend, { depth: .048, bevelEnabled: false, curveSegments: 18 }), wood, [0, 0, -.024]);
  }
}
const legs: PartSpec[] = [], screws: PartSpec[][] = [], pads: PartSpec[] = [];
for (const [i,a] of angles.entries()) {
  const leg = part('B', 'leg-' + i, 'leg', 'L 形层压曲木腿', 'Bent birch leg', '427 × 149 × 48 mm', '七层热压桦木',
    'leg', radial(a,.1655,.003), [0,a,0], radial(a,.16,-.07), [-.43 + .19*i, .024, .29], [pi/2,0,0],
    draw => drawLeg((geo, mat, pos = zero, rot = zero) => draw(geo,mat,[pos[0]-.1655,pos[1]-.003,pos[2]],rot)));
  legs.push(leg);
  screws.push(holes.map(([r,z],j) => {
    const screw = part('C','screw-'+i+'-'+j,'hardware','沉头木螺钉','Wood screw','Ø5 × 27 mm','镀锌钢','screw',
      radial(a,r,.413,z),zero,radial(a,.16,-.13),[.29+j*.028,.004,-.13+i*.032],zero,draw => {
        draw(new T.CylinderGeometry(.0026,.005,.0035,20), nickel,[0,.001,0]);
        draw(new T.CylinderGeometry(.002,.0025,.020,16),nickel,[0,.012,0]);
        draw(new T.ConeGeometry(.002,.006,16),nickel,[0,.024,0]);
        const helix = Array.from({length:97},(_,n) => new T.Vector3(.0022*Math.cos(n*pi/6), .004+n*.00018,.0022*Math.sin(n*pi/6)));
        draw(new T.TubeGeometry(new T.CatmullRomCurve3(helix),96,.00045,4,false),nickel);
        for(const turn of [0,pi/2]) draw(new T.BoxGeometry(.006,.00032,.0012),slot,[0,-.00079,0],[0,turn,0]);
      });
    screw.screwAxis = 'y';
    return screw;
  }));
  pads.push(part('D','felt-'+i,'hardware','防滑毛毡片','Felt glide','44 × 16 × 3 mm','压制毛毡','panel',
    radial(a,.165,.0015),[0,a,0],radial(a,.22,-.18),[.28+i*.035,.002,.035],zero,draw =>
      draw(new T.CylinderGeometry(1,1,.003,32).scale(.008,1,.022),felt)));
}

const start = stage('凳面朝下放稳','把 A 的光滑面放在纸板上，让四组预钻孔朝上。','收起圆凳面','确认孔中没有遗留螺钉，再包好凳面。',[seat],false,
  {caution:{icon:'protect',text:'清走纸板上的砂粒，保护桦木清漆。'}});
task(start,'放稳圆凳面',[seat],'snap');
for (const [i, leg] of legs.entries()) {
  const direction = ['右侧','后侧','左侧','前侧'][i];
  const align = stage('对齐'+direction+'曲木腿','将弯头的平舌贴到凳底。三个孔组成的三角形须与预钻孔重合。',
    '取走'+direction+'曲木腿','托住平舌提起整条腿，保护弯曲处。',[leg],false,
    {callouts:[{id:leg.id,text:'B',sub:'三孔平舌',pos:screws[i][1].assembledPos,partIds:[leg.id]}]});
  task(align,'放入'+direction+'曲木腿',[leg],'snap');
  const fix = stage('锁紧'+direction+'三个孔位','先让三颗螺钉全部咬上螺纹，再轮流拧至沉头贴平。',
    '旋出'+direction+'三颗螺钉','用手托住腿，依次退开三颗螺钉。',screws[i],false,
    {loupe:{kind:'cam-bolt',anchorPos:screws[i][0].assembledPos,caption:'螺钉从平舌下侧进入凳面'}});
  task(fix,'紧固'+direction+'三颗螺钉',screws[i],'screw');
}
const padStep = stage('贴好四片毛毡','将毛毡长轴沿腿宽居中，从中间向边缘压实。','揭下脚底毛毡','从边缘缓慢揭起毛毡片。',pads,false);
task(padStep,'压实四片脚垫',pads,'click-latch');
stage('翻正并检查落地','双手握住凳面边缘翻正，轻压四个方向检查脚底接触。','倒置圆凳','双手握住凳面翻转，将光滑面落在软垫上。',[seat],true,
  {caution:{icon:'align',text:'确认凳子平稳后再落座。'}});

const prepGuide: PrepGuide = {
  floorSpace:'留出 100 × 90 cm，铺好纸板。', people:'1 人',
  tools:[{id:'driver',name:'十字螺丝刀',iconKind:'screwdriver',required:true,workaround:'可用带匹配十字批头的手动棘轮柄。'}],
  checklist:inventory(), unpackCameraPos:[.45,1.65,1.3],unpackCameraTarget:[0,0,.22],
  unpackCallouts:inventory().map(item=>({id:item.id,text:item.code,sub:item.name,pos:stock.get(item.code)![0].unpackPos!,partIds:item.partIds})),
};
export const frostaModel: FurnitureModelDefinition = {
  meta:{id:'frosta',series:'FROSTA',cnName:'弗罗斯塔 圆凳',articleNumber:'242.862.05',category:'stool',categoryLabel:'凳子',
    subtitle:'桦木层压曲腿圆凳',dimensions:'35 × 35 × 45 cm',materialSummary:'桦木多层板、镀锌钢与毛毡',
    difficulty:'轻松',estimatedMinutes:15,partCount:5,hardwareCount:16,swatchHex:'#E4C79B',floorRingRadius:.29,
    tagline:'七层桦木沿弯头转过直角，托起一张薄圆凳面。',defaultCameraPos:overview,defaultCameraTarget:target,
    heroCameraPos:[.65,.53,.78],heroCameraTarget:target},
  parts,steps,buildTasks,prepGuide,buildParts,
};
