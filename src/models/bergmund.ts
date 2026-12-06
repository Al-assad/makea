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
    disassembleTip: reverse, partIds: ids, hardwareSummary, needItems, stagePose: index < uprightStep ? inverted : { pos: zero, rot: zero },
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
const overview:Vec3=[1.24,1.11,1.48], target:Vec3=[0,.47,0];
const uprightStep=6, inverted={pos:[0,.49,0] as Vec3,rot:[pi,0,0] as Vec3};
const cloth=finish(0xbab7a1,.96), thread=finish(0x95937f,.94), liner=finish(0xafa999,.97);
const oak=finish(0xc69a69,.68), steel=finish(0x777873,.40,.68);
function seatForm(w:number,h:number,d:number){
  const geo=box(w,h,d,.035), a=geo.attributes.position;
  for(let i=0;i<a.count;i++){
    const x=a.getX(i),y=a.getY(i),z=a.getZ(i);
    const taper=.94+.06*(z/d+.5);
    a.setXYZ(i,x*taper,y+.010*(1-(2*x/w)**2)*(1-(2*z/d)**2),z);
  }
  geo.computeVertexNormals();return geo;
}
function backForm(w:number,h:number,d:number){
  const geo=box(w,h,d,.027),a=geo.attributes.position;
  for(let i=0;i<a.count;i++){
    const x=a.getX(i),y=a.getY(i),z=a.getZ(i);
    a.setXYZ(i,x*(1-.08*(y/h+.5)),y-.012*(2*x/w)**2,z+.026*(2*x/w)**2);
  }
  geo.computeVertexNormals();return geo;
}
const deck=part('A','deck','frame','内衬座框','Lined seat frame','510 × 495 × 102 mm','木框、泡棉、底衬','panel',
  [0,.433,.068],zero,[0,.12,0],[-.41,.055,.22],zero,draw=>draw(seatForm(.510,.102,.495),liner));
const legs:PartSpec[]=[],bolts:PartSpec[]=[];
for(const [i,[sx,sz]] of [[-1,1],[1,1],[-1,-1],[1,-1]].entries()){
  const rear=sz<0, x=sx*.192,z=rear?-.157:.235;
  legs.push(part(rear?'C':'B','leg-'+i,'leg',rear?'后橡木腿':'前橡木腿','Tapered oak leg',
    '390 × 39 mm','实心橡木','leg',[x,.195,z],zero,[sx*.18,-.16,sz*.13],
    [.12+i*.088,.040,-.43],[pi/2,0,0],draw=>{
      const g=box(.039,.390,.039,.004),a=g.attributes.position;
      for(let j=0;j<a.count;j++){
        const t=.5-a.getY(j)/.390;
        a.setXYZ(j,a.getX(j)*(1-.31*t)+sx*.021*t,a.getY(j),a.getZ(j)*(1-.30*t)+sz*(rear?.074:.020)*t*t);
      }
      g.computeVertexNormals();draw(g,oak);
    }));
  const bolt=part('D','bolt-'+i,'hardware','角码锁紧螺栓','Corner bolt','M8 × 45 mm','钢','bolt',
    [x-sx*.012,.391,z],[0,0,-sx*pi/2],[sx*.25,-.08,sz*.20],[.12+i*.075,.008,-.78],[0,0,pi/2],draw=>{
      draw(new T.CylinderGeometry(.004,.004,.045,20),steel);
      draw(new T.CylinderGeometry(.007,.007,.006,6),steel,[0,-.023,0]);
    });
  bolt.screwAxis='x';bolts.push(bolt);
}
const backRot:Vec3=[-.145,0,0];
const backPos:Vec3=[0,.700,-.22];
const back=part('E','back','frame','弧面高靠背内胆','Upholstered back core','488 × 503 mm','木框、泡棉','panel',
  backPos,backRot,[0,.18,-.26],[-.42,.07,-.53],[pi/2,0,0],draw=>draw(backForm(.488,.503,.067),liner));
const seatCover=part('F','seat-cover','panel','可换座套','Tailored seat cover','520 × 505 mm','混纺织物','panel',
  deck.assembledPos,zero,[0,.33,.20],[.34,.07,.30],zero,draw=>draw(seatForm(.52,.112,.505),cloth));
const backCover=part('G','back-cover','panel','高背布套','Tailored back cover','498 × 515 mm','混纺织物','panel',
  backPos,backRot,[0,.53,-.12],[.35,.08,.94],[pi/2,0,0],draw=>{
    draw(backForm(.498,.515,.077),cloth);
    for(const s of [-1,1]){
      const seam:Vec3[]=[ [s*.234,-.24,.048],[s*.231,-.10,.052],[s*.225,.10,.052],[s*.218,.227,.048] ];
      draw(tube(seam,.0016),thread);
    }
  });
stage('倒放座框','将座框面朝下放在软垫上。','抬起空座框收存。','底衬朝上，四角安装位可见。',[deck],'snap');
stage('插入前腿','将两条前腿的粗端送入前角座。','托住座框抽出前腿。','腿脚轻微朝外张开。',legs.slice(0,2),'snap');
stage('锁紧前角码','从座框内侧旋紧两枚前螺栓。','扶稳前腿，旋出前螺栓。','先让螺栓入牙。',bolts.slice(0,2),'screw');
stage('插入后腿','将弯曲较大的后腿放入后角座。','向外提起后腿。','后脚尖朝椅背方向。',legs.slice(2),'snap');
stage('锁紧后角码','依次将两颗后螺栓旋至贴合。','旋出后角码螺栓。','两腿肩口贴合座框。',bolts.slice(2),'screw');
stage('包好座套','将套口翻过座框外沿，在底部展平包边。','沿底边松开座套，翻回正面。','布套四角与座角对齐。',[seatCover],'snap');
stage('翻正并装靠背','将餐椅翻正，沿座框后沿压入靠背。','托住靠背从安装座中提起。','靠背高端微向后倾。',[back],'slide-track',[0,.46,-.19]);
stage('套好高背布套','从顶部套下布套，两侧轮流向下展平。','从底边翻起，向上褪下布套。','两道侧缝沿靠背外缘排直。',[backCover],'snap');

const prepGuide:PrepGuide={
  floorSpace:'清出 220 × 260 cm 的平整区域，分开放置木件或软包件与五金。', people:'建议 2 人配合扶稳框架',
  tools:[{id:'mat',name:'保护垫',iconKind:'panel',required:true,workaround:'可用折叠纸板保护地面。'},
    {id:'wrench',name:'套筒扳手',iconKind:'allen-key',required:true,workaround:'可使用开口尺寸匹配的扳手。'}],
  checklist:inventory(), unpackCameraPos:[2.15,2.50,2.75],unpackCameraTarget:[0,.10,-.10],
  unpackCallouts:inventory().map(item=>({id:item.id,text:item.code,sub:item.name,
    pos:stock.get(item.code)![0].unpackPos!,partIds:item.partIds})),
};
export const bergmundModel:FurnitureModelDefinition={
  meta:{id:'ikea-89640434',series:'BERGMUND',cnName:'伯格蒙 椅子',articleNumber:'896.404.34',category:'chair',
    categoryLabel:'高背软包餐椅',subtitle:'高背软包餐椅',dimensions:'52 × 59 × 95 cm',materialSummary:'混纺布套、泡棉、橡木',
    difficulty:'适中',estimatedMinutes:25,partCount:parts.filter(p=>p.category!=='hardware').length,
    hardwareCount:parts.filter(p=>p.category==='hardware').length,swatchHex:'#BAB7A1',floorRingRadius:.63,
    tagline:'高背侧缝顺着弧面下垂，布套下露出四条收细的橡木腿。',defaultCameraPos:overview,defaultCameraTarget:target,heroCameraPos:[1.08,.90,1.36],heroCameraTarget:target},
  parts,steps,buildTasks,prepGuide,buildParts,
};
