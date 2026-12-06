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
const overview:Vec3=[1.30,.98,1.51], target:Vec3=[0,.36,0];
const uprightStep=6, inverted={pos:[0,.35,0] as Vec3,rot:[pi,0,0] as Vec3};
const cloth=finish(0xb47f61,.96),welt=finish(0x92644e,.96);
const steel=finish(0x363536,.47,.56), cap=finish(0x292827,.88), fastener=finish(0xa6a199,.39,.70);
const deck=part('A','deck','frame','圆角座盘','Upholstered seat pan','636 × 578 × 84 mm','软包木框','panel',
  [0,.308,.022],zero,[0,.11,.02],[-.45,.05,.28],zero,draw=>{
    draw(box(.636,.084,.578,.041),cloth);
    for(const s of [-1,1]) for(const t of [-1,1])
      draw(box(.067,.007,.065,.010),steel,[s*.224,-.044,t*.194]);
  });
const legs:PartSpec[]=[],bolts:PartSpec[]=[];
for(const [i,[sx,sz]] of [[-1,1],[1,1],[-1,-1],[1,-1]].entries()){
  const base=new T.Vector3(sx*.278,.005,sz*.255+.022), mount=new T.Vector3(sx*.224,.263,sz*.194+.022);
  const dir=mount.clone().sub(base), length=dir.length(), mid=base.clone().lerp(mount,.5);
  const euler=new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),dir.normalize()));
  legs.push(part('B','leg-'+i,'leg','外撇锥形钢腿','Splayed tapered steel leg','Ø26 × 270 mm','粉末涂层钢','leg',
    mid.toArray(),[euler.x,euler.y,euler.z],[sx*.17,-.16,sz*.19],[.18+i*.09,.019,-.41],[pi/2,0,0],draw=>{
      draw(new T.CylinderGeometry(.013,.0075,length,28),steel);
      draw(new T.CylinderGeometry(.008,.007,.005,24),cap,[0,-length/2-.002,0]);
      draw(new T.CylinderGeometry(.023,.019,.010,24),steel,[0,length/2-.004,0]);
    }));
  bolts.push(part('C','fixing-'+i,'hardware','脚座固定螺栓','Leg plate bolt','M6 × 22 mm','镀锌钢','bolt',
    [mount.x-sx*.020,.266,mount.z],zero,[sx*.24,-.08,sz*.23],[.18+i*.075,.006,-.66],[pi/2,0,0],draw=>{
      draw(new T.CylinderGeometry(.003,.003,.022,16),fastener);
      draw(new T.CylinderGeometry(.0055,.0055,.004,6),fastener,[0,-.011,0]);
    }));
  bolts[i].screwAxis='y';
}
// Sweep a padded upright section along a horseshoe. The rim rises toward the back and rounds into each nose.
function shellPoint(a:number,b:number):Vec3 {
  const limit=2.24, rise=(Math.cos(a)+1)*.5;
  const nose=Math.min(1,(limit-Math.abs(a))/.18);
  const round=Math.sqrt(Math.max(0,1-(1-nose)**2));
  const radius=.046*round*Math.cos(b);
  const top=.108+.151*rise, bottom=-.137;
  return [(.309+radius)*Math.sin(a),(top+bottom)*.5+(top-bottom)*.5*round*Math.sin(b),
    -(.284+radius)*Math.cos(a)];
}
const surround=part('D','surround','frame','环抱式软包椅壳','Continuous tub shell','710 × 525 × 396 mm','弯曲木框、泡棉、织物','armchair',
  [0,.471,0],zero,[0,.30,-.29],[.32,.141,.36],zero,draw=>{
    const positions:number[]=[],uv:number[]=[],indices:number[]=[];
    for(let i=0;i<=80;i++) for(let j=0;j<=28;j++){
      positions.push(...shellPoint(-2.24+4.48*i/80,2*pi*j/28));
      uv.push(i/80,j/28);
      if(i && j){
        const k=i*29+j; indices.push(k-30,k-29,k,k-30,k,k-1);
      }
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(indices);geo.computeVertexNormals();
    const fabric=cloth.clone();fabric.side=T.DoubleSide;draw(geo,fabric);
    const seam=Array.from({length:65},(_,i)=>shellPoint(-2.21+4.42*i/64,pi*.62));
    draw(tube(seam,.0018),welt);
  });
const cushion=part('E','cushion','panel','圆角厚座垫','Rounded seat cushion','568 × 523 × 102 mm','泡棉、织物','panel',
  [0,.392,.064],zero,[0,.45,.19],[-.43,.068,-.48],zero,draw=>pillow(draw,.568,.102,.523));
stage('翻放座盘','铺软垫，翻转座盘露出四个钢制安装位。','提起座盘收存。','座盘面由软垫承托。',[deck],'snap');
stage('定位前腿','将前侧两腿的肩盘贴到座盘底面。','托住肩盘拔出前腿。','前脚朝外撇。',legs.slice(0,2),'snap');
stage('紧固前脚','让前脚螺栓对准偏置安装孔并旋紧。','旋下前脚螺栓。','肩盘边缘贴平。',bolts.slice(0,2),'screw');
stage('定位左后腿','将左后腿压入左后脚座。','托起左后腿。','腿尖朝左后方。',[legs[2]],'snap');
stage('定位右后腿','将右后腿压入对侧脚座。','托起右后腿。','两后腿倾角对称。',[legs[3]],'snap');
stage('紧固后脚','旋紧两枚后脚螺栓，再翻正座盘。','抬稳座盘并松开后脚螺栓。','翻起时托住座盘。',bolts.slice(2),'screw');
stage('放入环抱椅壳','将椅壳两端朝前，沿座盘后沿落入定位槽。','双手托住两端，向上提出椅壳。','后侧高点对准座盘中线。',[surround],'slide-track',[0,.35,-.25]);
stage('铺好座垫','先放后边，再将前端压进扶手之间。','从前沿托起座垫。','留出均匀的侧缝。',[cushion],'snap');

const prepGuide:PrepGuide={
  floorSpace:'清出 220 × 260 cm 的平整区域，分开放置木件或软包件与五金。', people:'建议 2 人配合扶稳框架',
  tools:[{id:'mat',name:'保护垫',iconKind:'panel',required:true,workaround:'可用折叠纸板保护地面。'},
    {id:'wrench',name:'套筒扳手',iconKind:'allen-key',required:true,workaround:'可使用开口尺寸匹配的扳手。'}],
  checklist:inventory(), unpackCameraPos:[2.15,2.50,2.75],unpackCameraTarget:[0,.10,-.10],
  unpackCallouts:inventory().map(item=>({id:item.id,text:item.code,sub:item.name,
    pos:stock.get(item.code)![0].unpackPos!,partIds:item.partIds})),
};
export const herrakraModel:FurnitureModelDefinition={
  meta:{id:'ikea-10535544',series:'HERRÅKRA',cnName:'赫洛克拉 扶手椅',articleNumber:'105.355.44',category:'chair',
    categoryLabel:'环抱式小扶手椅',subtitle:'环抱式小扶手椅',dimensions:'71 × 66 × 73 cm',materialSummary:'软包木框、泡棉、粉末涂层钢',
    difficulty:'适中',estimatedMinutes:25,partCount:parts.filter(p=>p.category!=='hardware').length,
    hardwareCount:parts.filter(p=>p.category==='hardware').length,swatchHex:'#B47F61',floorRingRadius:.63,
    tagline:'一圈软包从高靠背落向两端圆头扶手，黑色锥脚向外张开。',defaultCameraPos:overview,defaultCameraTarget:target,heroCameraPos:[1.08,.90,1.36],heroCameraTarget:target},
  parts,steps,buildTasks,prepGuide,buildParts,
};
