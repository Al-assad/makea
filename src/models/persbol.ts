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
const overview:Vec3=[1.32,1.06,1.54],target:Vec3=[0,.41,0];
const timber=finish(0x99643c,.61), endgrain=finish(0x825432,.69);
const cloth=finish(0xe4d9bd,.98),welt=finish(0xc8bb9e,.97),steel=finish(0xa29c8c,.37,.65);
function turned(from:Vec3,to:Vec3,bottom:number,top:number){
  const a=new T.Vector3(...from),b=new T.Vector3(...to),axis=b.clone().sub(a);
  const g=new T.CylinderGeometry(top,bottom,axis.length(),28);
  g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),axis.normalize()));
  const mid=a.lerp(b,.5);return g.translate(mid.x,mid.y,mid.z);
}
const sides:PartSpec[]=[];
for(const side of [-1,1]){
  sides.push(part(side<0?'A':'B','side-'+side,'frame',side<0?'左侧木架':'右侧木架','Solid timber side frame',
    '650 × 665 mm','染色实木','panel',[side*.30,.345,0],zero,[side*.26,.08,0],
    [side*.58,.060,.34],[0,0,pi/2],draw=>{
      draw(turned([side*.021,-.345,.294],[0,.233,.214],.018,.022),timber);
      draw(turned([side*.016,-.345,-.280],[0,.303,-.300],.018,.023),timber);
      draw(box(.034,.061,.52,.008),timber,[0,-.018,-.01]);
      // The handrail widens toward the palm at the front and rises toward the rear post.
      const rail=box(.081,.036,.615,.016),a=rail.attributes.position;
      for(let i=0;i<a.count;i++){
        const t=a.getZ(i)/.615+.5;
        a.setXYZ(i,a.getX(i)*(.74+.26*t)+side*.005*t,a.getY(i)+.065*(1-t),a.getZ(i));
      }
      rail.computeVertexNormals();draw(rail,timber,[0,.227,-.042]);
      for(const z of [-.252,.242])draw(new T.CylinderGeometry(.008,.008,.002,24),endgrain,
        [side*.018,-.018,z],[0,0,pi/2]);
    }));
}
const front=part('C','front-rail','rail','前横档','Front stretcher','602 × 50 mm','实木','rail',
  [0,.326,.242],zero,[0,.08,.29],[-.22,.029,-.32],zero,draw=>draw(box(.602,.05,.031,.006),timber));
const rear=part('D','rear-rail','rail','后横档','Rear stretcher','602 × 50 mm','实木','rail',
  [0,.326,-.251],zero,[0,.08,-.32],[-.22,.029,-.43],zero,draw=>draw(box(.602,.05,.031,.006),timber));
const bolts:PartSpec[]=[];
for(const s of [-1,1]) for(const z of [-.251,.242]){
  const bolt=part('E','bolt-'+s+'-'+z,'hardware','穿框螺栓','Frame bolt','M6 × 44 mm','钢','bolt',
    [s*.295,.326,z],[0,0,s*pi/2],[s*.38,-.10,z*.64],[s*.15,.007,-.75+z*.24],[0,0,pi/2],draw=>{
      draw(new T.CylinderGeometry(.003,.003,.044,16),steel);
      draw(new T.CylinderGeometry(.006,.006,.004,6),steel,[0,-.022,0]);
    });
  bolt.screwAxis='x';bolts.push(bolt);
}
const sling=part('F','sling','panel','绷带座架','Webbed seat deck','567 × 535 mm','实木、织带','panel',
  [0,.351,0],zero,[0,.19,.10],[.48,.019,-.38],zero,draw=>{
    const web=finish(0x8d7861,.96);
    for(const s of [-1,1])draw(box(.566,.021,.035,.005),timber,[0,0,s*.249]);
    for(let i=-3;i<=3;i++)draw(box(.059,.006,.50,.002),web,[i*.077,.005,0]);
    for(let i=-2;i<=2;i++)draw(box(.565,.005,.062,.002),web,[0,.009,i*.091]);
  });
const back=part('G','spindle-back','frame','弧顶栅栏靠背','Spindle back','607 × 493 mm','车削实木','armchair',
  [0,.586,-.255],zero,[0,.27,-.34],[-.43,.103,-1.12],[pi/2,0,0],draw=>{
    const upper=(x:number):Vec3=>[x,.235-.048*(x/.29)**2,-.074+.077*(x/.29)**2];
    const lower=(x:number):Vec3=>[x*.98,-.235,-.005+.036*(x/.29)**2];
    const xs=Array.from({length:21},(_,i)=>-.29+i*.029);
    draw(tube(xs.map(upper),.018),timber);draw(tube(xs.map(lower),.014),timber);
    for(let i=-5;i<=5;i++){
      const x=i*.056;
      draw(turned(lower(x),upper(x),i%5===0 && i!==0?.014:.009,.010),timber);
    }
  });
const seat=part('H','seat','panel','厚座垫','Loose seat cushion','575 × 552 × 105 mm','织物、泡棉','panel',
  [0,.415,.072],zero,[0,.32,.19],[.43,.068,-1.14],zero,draw=>pillow(draw,.575,.105,.552));
const lumbar=part('J','back-pillow','panel','软靠垫','Loose back pad','482 × 302 × 95 mm','织物、纤维填充','panel',
  [0,.587,-.189],[pi/2-.22,0,0],[.08,.45,-.08],[.02,.061,.92],zero,draw=>pillow(draw,.482,.095,.302));
stage('扶稳左侧架','将左侧架放在地面，扶住扶手前端。','抱住侧架收存。','弯曲的扶手后端较高。',[sides[0]],'snap');
stage('接入前后横档','将两道横档从内侧推入左侧架。','托住横档并从侧架抽出。','横档端面贴紧木架。',[front,rear],'slide-track');
stage('合上右侧架','将右侧架同时对准前后横档端部。','松开固定件后移开右侧架。','保持两道横档平行。',[sides[1]],'snap');
stage('紧固左侧框架','从外侧拧入左侧架前后固定螺栓。','松开左侧两颗螺栓。','两处轮流旋紧。',bolts.slice(0,2),'screw');
stage('紧固右侧框架','在对侧拧入另两枚穿框螺栓。','旋出右侧两枚螺栓。','四脚同时着地。',bolts.slice(2),'screw');
stage('放入绷带座架','将座架放在横档上方，让四角搭稳。','托住座架两端提起。','织带交叠的一面朝上。',[sling],'snap');
stage('接入栅栏靠背','双手握住外侧立柱，将靠背下端接入后横档。','扶住两端提起栅背。','弧顶朝后弯曲。',[back],'slide-track',[0,.351,-.25]);
stage('安放厚座垫','将座垫落在绷带上，滚边沿前横档排齐。','从前边向上抱起座垫。','侧边避开扶手立柱。',[seat],'snap');
stage('放好软靠垫','让靠垫下沿贴在座垫后端，上沿倚住木栅。','提起靠垫收存。','扶住布面整理两角。',[lumbar],'snap');

const prepGuide:PrepGuide={
  floorSpace:'清出 220 × 260 cm 的平整区域，分开放置木件或软包件与五金。', people:'建议 2 人配合扶稳框架',
  tools:[{id:'mat',name:'保护垫',iconKind:'panel',required:true,workaround:'可用折叠纸板保护地面。'},
    {id:'wrench',name:'套筒扳手',iconKind:'allen-key',required:true,workaround:'可使用开口尺寸匹配的扳手。'}],
  checklist:inventory(), unpackCameraPos:[2.15,2.50,2.75],unpackCameraTarget:[0,.10,-.10],
  unpackCallouts:inventory().map(item=>({id:item.id,text:item.code,sub:item.name,
    pos:stock.get(item.code)![0].unpackPos!,partIds:item.partIds})),
};
export const persbolModel:FurnitureModelDefinition={
  meta:{id:'ikea-50523327',series:'PERSBOL',cnName:'佩斯博尔 扶手椅',articleNumber:'505.233.27',category:'chair',
    categoryLabel:'栅背实木休闲椅',subtitle:'栅背实木休闲椅',dimensions:'69 × 70 × 84 cm',materialSummary:'实木、织带、布艺软垫',
    difficulty:'适中',estimatedMinutes:25,partCount:parts.filter(p=>p.category!=='hardware').length,
    hardwareCount:parts.filter(p=>p.category==='hardware').length,swatchHex:'#99643C',floorRingRadius:.63,
    tagline:'十一根木栅顺着弧顶逐渐降低，厚座垫嵌在外露木架之间。',defaultCameraPos:overview,defaultCameraTarget:target,heroCameraPos:[1.08,.90,1.36],heroCameraTarget:target},
  parts,steps,buildTasks,prepGuide,buildParts,
};
