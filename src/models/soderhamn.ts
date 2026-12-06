import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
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
  return [...stock].sort(([a], [b]) => a.localeCompare(b)).map(([code, group]) => ({
    id: code, code, name: group[0].name, spec: group[0].dimensions, qty: group.length,
    iconKind: group[0].iconKind!, partIds: group.map(p => p.id), isHardware: group[0].category === 'hardware',
  }));
}

function stage(title: string, description: string, reverse: string, caution: string,
  active: PartSpec[], interaction: BuildTask['interaction'], anchor: Vec3 = active[0].assembledPos) {
  const index = steps.length;
  const ids = active.map(p => p.id);
  const needItems = inventory().flatMap(item => {
    const matches = item.partIds.filter(id => ids.includes(id));
    return matches.length ? [{ code: item.code, name: item.name, iconKind: item.iconKind,
      spec: item.spec, qty: String(matches.length), highlightPartIds: matches }] : [];
  });
  const first = active[0];
  const hardware = active.filter(p => p.category === 'hardware');
  const hardwareSummary = hardware.length ? hardware[0].name + ' × ' + hardware.length : '无需另取五金';
  steps.push({ index, title, description, tip: caution, disassembleTitle: reverse, disassembleDescription: reverse,
    disassembleTip: reverse, partIds: ids, hardwareSummary, needItems, stagePose: { pos: zero, rot: zero },
    cameraPos: overview, cameraTarget: target, caution: { icon: 'align', text: caution },
    hardwareBadge: { iconKind: first.iconKind!, count: active.length, label: hardware.length ? hardwareSummary : title },
    loupe: { kind: interaction === 'screw' ? 'cam-bolt' : 'shelf-pin', anchorPos: anchor, caption: caution },
    callouts: needItems.map(item => ({ id: item.highlightPartIds[0], text: item.code, sub: item.name,
      pos: parts.find(p => p.id === item.highlightPartIds[0])!.assembledPos, partIds: item.highlightPartIds })) });
  active.forEach(p => Object.assign(p, { stepIndex: index, tip: description, disassembleTip: reverse }));
  buildTasks.push({ id: 'build-' + (index + 1), label: title, sublabel: description, interaction,
    guideStepIndex: index, partIds: ids, primaryPartId: first.id, needsAlignment: interaction !== 'screw', hardwareHint: hardwareSummary });
}

const box = (w:number,h:number,d:number,r:number) => new RoundedBoxGeometry(w,h,d,5,r);
function tube(points:Vec3[],radius:number,closed=false) {
  const curve = new T.CatmullRomCurve3(points.map(v=>new T.Vector3(...v)), closed);
  return new T.TubeGeometry(curve, Math.max(32,points.length*2),radius,8,closed);
}
// A crown on both broad faces keeps the loose cushion reversible; the welt follows the rounded corners.
function pillow(draw:Draw,w:number,h:number,d:number) {
  const r=Math.min(h*.4,.065), geometry=box(w,h,d,r);
  const attr=geometry.attributes.position;
  for(let i=0;i<attr.count;i++){
    const x=attr.getX(i), y=attr.getY(i), z=attr.getZ(i);
    attr.setY(i,y+Math.sign(y)*.012*(1-(2*x/w)**2)*(1-(2*z/d)**2));
  }
  geometry.computeVertexNormals(); draw(geometry,cloth);
  for(const y of [-1,1]){
    const points:Vec3[]=[];
    for(const [sx,sz,start] of [[1,1,0],[-1,1,pi/2],[-1,-1,pi],[1,-1,3*pi/2]]){
      for(let j=0;j<=8;j++){
        const a=start+j*pi/16;
        points.push([sx*(w/2-r)+r*.97*Math.cos(a), y*(h/2-r*.7), sz*(d/2-r)+r*.97*Math.sin(a)]);
      }
    }
    draw(tube(points,.002,true),welt);
  }
}
const overview:Vec3=[1.69,1.22,1.93], target:Vec3=[0,.40,0];
const cloth=finish(0x91a19a,.97), welt=finish(0x75867e,.95);
const chrome=finish(0xc4ccd0,.19,.85), rubber=finish(0x3e4140,.90);
const deck=part('A','platform','frame','薄型悬挂底框','Suspension platform','1050 × 990 × 105 mm','木框、织物','panel',
  [0,.195,0],zero,[0,.12,0],[-.65,.056,.05],zero,draw=>{
    draw(box(1.05,.105,.99,.026),cloth);
    for(const x of [-.441,.441]) for(const z of [-.412,.412])
      draw(new T.CylinderGeometry(.027,.024,.006,24),chrome,[x,-.054,z]);
  });
const feet:PartSpec[]=[];
for(const [i,[sx,sz]] of [[-1,1],[1,1],[-1,-1],[1,-1]].entries()){
  const foot=part('B','foot-'+i,'leg','镀铬细脚','Chrome leg','Ø26 × 145 mm','镀铬钢、橡胶','leg',
    [sx*.441,.072,sz*.412],zero,[sx*.18,-.15,sz*.18],[-.80+i*.12,.016,-.67],[pi/2,0,0],draw=>{
      draw(new T.CylinderGeometry(.013,.010,.136,32),chrome);
      draw(new T.CylinderGeometry(.011,.011,.005,24),rubber,[0,-.0695,0]);
      draw(new T.CylinderGeometry(.004,.004,.016,16),chrome,[0,.076,0]);
    });
  foot.screwAxis='y'; feet.push(foot);
}
const back=part('C','back','panel','低矮后背板','Low back frame','1030 × 510 × 80 mm','软包木框','panel',
  [0,.473,-.434],[-.08,0,0],[0,.27,-.33],[.68,.048,.04],[pi/2,0,0],
  draw=>draw(box(1.03,.51,.08,.031),cloth));
const arms:PartSpec[]=[], knobs:PartSpec[]=[];
for(const side of [-1,1]){
  arms.push(part(side<0?'D':'E','arm-'+side,'panel',side<0?'左薄扶手':'右薄扶手','Slim upholstered arm',
    '67 × 930 × 330 mm','软包木框','panel',[side*.49,.393,.019],zero,[side*.31,.11,0],
    [side*.81,.039,1.03],[0,0,pi/2],draw=>draw(box(.067,.33,.93,.027),cloth)));
  knobs.push(part('F','knob-'+side,'hardware','侧框手拧旋钮','Threaded arm knob','M8 × 36 mm','钢、尼龙','bolt',
    [side*.461,.233,.28],[0,0,-side*pi/2],[side*.47,-.08,.12],[side*.13,.019,-.59],zero,draw=>{
      draw(new T.CylinderGeometry(.004,.004,.036,18),chrome);
      draw(new T.CylinderGeometry(.018,.017,.009,12),rubber,[0,-.018,0]);
    }));
  knobs[knobs.length-1].screwAxis='x';
}
const seat=part('G','seat','panel','深座坐垫','Deep seat cushion','915 × 895 × 145 mm','织物、高回弹泡棉','panel',
  [0,.315,.044],zero,[0,.32,.32],[-.58,.086,-1.27],zero,draw=>pillow(draw,.915,.145,.895));
const large=part('H','large-pillow','panel','大靠枕','Wide back pillow','810 × 475 × 155 mm','纤维填充','panel',
  [0,.582,-.292],[pi/2-.19,0,0],[0,.50,-.11],[.52,.09,-.89],zero,draw=>pillow(draw,.810,.155,.475));
const small=part('J','small-pillow','panel','腰靠小枕','Lumbar pillow','510 × 300 × 120 mm','纤维填充','panel',
  [.086,.51,-.126],[pi/2-.29,.065,-.07],[.18,.56,.22],[.52,.073,-1.45],zero,draw=>pillow(draw,.51,.12,.30));
stage('架起薄底框','两人托住底框两侧，在下方留出旋脚空间。','两人抬起底框收存。','保持四角水平。',[deck],'snap');
stage('旋入前脚','从前侧两个底座垂直旋入细脚。','托住底框，旋出前脚。','螺纹沿脚轴入孔。',feet.slice(0,2),'screw');
stage('旋入后脚','装好后侧两脚，再让四脚同时着地。','抬稳底框后旋出后脚。','金属脚肩贴合安装盘。',feet.slice(2),'screw');
stage('插入后背板','顺着底框后沿将背板放入安装位。','向上提出后背板。','背板向后微倾。',[back],'slide-track');
stage('安装两侧扶手','将两个窄扶手放到底框两侧，前端与底框对齐。','向外移开两侧扶手。','两侧下端孔位对齐。',arms,'snap');
stage('锁紧侧框旋钮','从内侧拧入两个旋钮，扶手贴合底框。','托稳扶手，反向拧出旋钮。','用手旋紧即可。',knobs,'screw');
stage('铺平深座坐垫','将坐垫后沿推近背板，再放下前沿。','托起坐垫前沿向前抽出。','滚边避开扶手夹缝。',[seat],'snap');
stage('放好大靠枕','将大靠枕居中，沿后板自然后倾。','双手提起大靠枕。','枕角展开。',[large],'snap');
stage('叠放腰靠','把小枕放在大枕前方，稍偏向一侧。','提起小枕。','下缘由坐垫承托。',[small],'snap');

const prepGuide: PrepGuide = {
  floorSpace: '清出 300 × 320 cm 的平整地面。', people: '2 人配合搬放',
  tools: [{ id:'mat', name:'保护垫', iconKind:'panel', required:true, workaround:'可展开纸箱垫在零件下方。' }],
  checklist: inventory(), unpackCameraPos:[2.55,3.25,3.34], unpackCameraTarget:[0,.12,-.12],
  unpackCallouts:inventory().map(item=>({ id:item.id, text:item.code, sub:item.name,
    pos:stock.get(item.code)![0].unpackPos!, partIds:item.partIds })),
};
export const soderhamnModel:FurnitureModelDefinition={
  meta:{ id:'ikea-99622217', series:'SÖDERHAMN', cnName:'索德汉 单人沙发/扶手椅', articleNumber:'996.222.17',
    category:'chair', categoryLabel:'深座模块扶手椅', subtitle:'深座模块扶手椅', dimensions:'105 × 99 × 83 cm',
    materialSummary:'织物、泡棉、镀铬钢', difficulty:'适中', estimatedMinutes:25,
    partCount:parts.filter(p=>p.category!=='hardware').length, hardwareCount:parts.filter(p=>p.category==='hardware').length,
    swatchHex:'#91A19A', floorRingRadius:.76, tagline:'细脚托起超深的低座面，大小靠枕在薄背板前交叠。', defaultCameraPos:overview, defaultCameraTarget:target,
    heroCameraPos:[1.24,0.96,1.68], heroCameraTarget:target },
  parts, steps, buildTasks, prepGuide, buildParts,
};
