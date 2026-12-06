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
    assembledRot: rot, explodeOffset: explode, unpackPos, unpackRot, approachOffset: [explode[0]*.24, explode[1]*.24, explode[2]*.24],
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
    cameraPos: overview, cameraTarget: target, caution: { icon: index === uprightStep ? 'two-people' : 'align', text: caution },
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
  const r=Math.min(h*.4,.065), geometry=new T.BoxGeometry(w,h,d,40,14,36);
  const a=geometry.attributes.position, half=new T.Vector3(w/2-r,h/2-r,d/2-r);
  const low=half.clone().negate(),v=new T.Vector3(),core=new T.Vector3();
  for(let i=0;i<a.count;i++){
    v.fromBufferAttribute(a,i);
    core.copy(v).clamp(low,half);
    v.sub(core).setLength(r).add(core);
    const nx=2*v.x/w,nz=2*v.z/d, crown=(1-nx*nx)*(1-nz*nz);
    // Short compression folds fade before they reach the crown.
    const folds=Math.exp(-((Math.abs(nx)-.88)**2)/.005)*Math.sin(19*nz+3*nx);
    v.y+=Math.sign(v.y)*crown*(Math.min(.020,h*.11)-.010*folds);
    a.setXYZ(i,v.x,v.y,v.z);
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

function wovenCover(fabric:T.MeshStandardMaterial, seam:T.MeshStandardMaterial) {
  const n=32, pixels=new Uint8Array(n*n*4);
  for(let y=0;y<n;y++) for(let x=0;x<n;x++){
    const value=231+Math.round(9*Math.cos(pi*x/2)+8*Math.cos(pi*y/2+pi*Math.floor(x/2)));
    pixels.set([value,value,value,255],4*(x+y*n));
  }
  const weave=new T.DataTexture(pixels,n,n);
  weave.wrapS=weave.wrapT=T.RepeatWrapping; weave.repeat.set(24,24);
  weave.magFilter=T.LinearFilter; weave.minFilter=T.LinearMipmapLinearFilter;
  weave.generateMipmaps=true; weave.needsUpdate=true; fabric.map=seam.map=weave;
}

const overview:Vec3=[2.38,1.45,2.42],target:Vec3=[0,.40,0];
const uprightStep=3,inverted={pos:[0,.245,0] as Vec3,rot:[pi,0,0] as Vec3};
const cloth=finish(0xd5cfc5,.98),welt=finish(0xc3bcb2,.98),web=finish(0x877c6c,.95);
const chrome=finish(0xc2c9cb,.20,.85), nylon=finish(0x413f3b,.85);
wovenCover(cloth,welt);

const deck=part('A','deck','frame','绷带悬挂座框','Webbed suspension deck','1860 × 990 × 105 mm','软包木框、弹性织带','panel',
  [0,.1925,0],zero,[0,.11,0],[0,.053,0],zero,draw=>{
    for(const z of [-.469,.469])draw(box(1.86,.105,.052,.014),cloth,[0,0,z]);
    for(const x of [-.903,.903])draw(box(.054,.105,.886,.013),cloth,[x,0,0]);
    draw(box(.046,.063,.89,.005),nylon,[0,-.012,0]);
    // Alternate which ribbon passes over each crossing. The anchors sit just inside the padded rails.
    for(let i=0;i<18;i++){
      const x=(i-8.5)*.098;
      const g=new T.BoxGeometry(.062,.003,.894,1,1,84),a=g.attributes.position;
      for(let n=0;n<a.count;n++)a.setY(n,a.getY(n)+.004*Math.cos(pi*(a.getZ(n)/.105+3.5+i)));
      g.computeVertexNormals();draw(g,web,[x,.044,0]);
      for(const z of [-.447,.447]){
        draw(box(.069,.004,.014,.001),chrome,[x,.047,z]);
        for(const shift of [-.023,.023])draw(new T.CylinderGeometry(.0028,.0028,.002,12),nylon,[x+shift,.050,z]);
      }
    }
    for(let j=0;j<8;j++){
      const z=(j-3.5)*.105;
      const g=new T.BoxGeometry(1.766,.003,.056,128,1,1),a=g.attributes.position;
      for(let n=0;n<a.count;n++)a.setY(n,a.getY(n)-.004*Math.cos(pi*(a.getX(n)/.098+8.5+j)));
      g.computeVertexNormals();draw(g,web,[0,.044,z]);
    }
    for(const x of [-.825,.825]) for(const z of [-.405,.405])
      draw(new T.CylinderGeometry(.027,.026,.007,28),chrome,[x,-.053,z]);
  });
const feet:PartSpec[]=[];
for(const [i,[sx,sz]] of [[-1,1],[1,1],[-1,-1],[1,-1]].entries()){
  const foot=part('B','foot-'+i,'leg','镀铬细脚','Chrome tubular leg','Ø25 × 138 mm','镀铬钢、尼龙','leg',
    [sx*.825,.069,sz*.405],zero,[sx*.21,-.16,sz*.16],[-.68+i*.13,.023,-.70],[pi/2,0,0],draw=>{
      draw(new T.CylinderGeometry(.0125,.010,.130,28),chrome);
      draw(new T.CylinderGeometry(.010,.010,.004,24),nylon,[0,-.067,0]);
      draw(new T.CylinderGeometry(.022,.014,.005,28),chrome,[0,.065,0]);
      draw(new T.CylinderGeometry(.004,.004,.018,16),chrome,[0,.074,0]);
    }); foot.screwAxis='y';feet.push(foot);
}
const back=part('C','back','panel','低背长板','Low upholstered back','1730 × 485 × 85 mm','织物、木框','panel',
  [0,.474,-.434],[-.075,0,0],[0,.23,-.36],[0,.10,-1.10],[pi/2,0,0],draw=>{
    draw(box(1.730,.485,.085,.034),cloth);
    for(const x of [-.64,.64]) draw(box(.046,.087,.009,.004),chrome,[x,-.249,.030]);
  });
const arms:PartSpec[]=[],knobs:PartSpec[]=[];
for(const side of [-1,1]){
  arms.push(part(side<0?'D':'E','arm-'+side,'panel',side<0?'左窄扶手':'右窄扶手','Low slim arm',
    '64 × 946 × 333 mm','织物、木框','panel',[side*.897,.397,.010],zero,[side*.32,.13,0],
    [side*1.34,.035,.08],[0,0,pi/2],draw=>{
      draw(box(.064,.333,.946,.028),cloth);
      for(const z of [-.31,.30])draw(box(.006,.065,.033,.002),chrome,[-side*.026,-.185,z]);
    }));
  for(const end of [-1,1]){
    const knob=part('F','knob-'+side+'-'+end,'hardware','侧框锁紧旋钮','Threaded side knob','M8 × 32 mm','尼龙、钢','bolt',
      [side*.875,.218,.010+(end<0?-.31:.30)],[0,0,-side*pi/2],[side*.5,-.08,end*.13],
      [side*(.39+end*.07),.025,-.81],zero,draw=>{
        draw(new T.CylinderGeometry(.004,.004,.032,16),chrome);
        draw(new T.CylinderGeometry(.017,.017,.010,12),nylon,[0,-.020,0]);
        draw(new T.CylinderGeometry(.012,.012,.002,24),chrome,[0,-.014,0]);
      });knob.screwAxis='x';knobs.push(knob);
  }
}
const seats:PartSpec[]=[],backs:PartSpec[]=[],throws:PartSpec[]=[];
for(const s of [-1,1]){
  seats.push(part('G','seat-'+s,'panel','宽幅深座垫','Wide deep seat cushion','862 × 883 × 145 mm','织物、高回弹泡棉','panel',
    [s*.433,.310,.049],zero,[s*.12,.32,.32],[s*.53,.087,1.18],zero,draw=>pillow(draw,.862,.145,.883)));
  backs.push(part('H','pillow-'+s,'panel','大靠枕','Loose back pillow','840 × 465 × 177 mm','纤维填充、织物','panel',
    [s*.424,.5915,-.291],[pi/2-.20,0,0],[s*.17,.52,-.18],[s*.52,.109,-1.78],zero,
    draw=>pillow(draw,.840,.177,.465)));
  throws.push(part('J','throw-'+s,'panel','松软小抱枕','Scatter cushion','400 × 323 × 126 mm','纤维填充、织物','panel',
    [s*.57,.527,-.102],[pi/2-.29,s*.10,-s*.09],[s*.24,.57,.21],[s*1.20,.076,1.24],zero,
    draw=>pillow(draw,.400,.126,.323)));
}
stage('倒放薄座框','在软毯上翻转座框，令四个脚盘朝上。','抬起座框收存。','握住周边框条搬运。',[deck],'snap');
stage('旋入两条前脚','沿前侧两脚盘中心旋入细脚。','旋出前侧脚管。','脚管螺纹垂直接合。',feet.slice(0,2),'screw');
stage('旋入两条后脚','将后脚拧至脚肩贴合金属盘。','托住座框并旋出后脚。','四只脚肩贴平脚盘。',feet.slice(2),'screw');
stage('翻正并插入低背','两人将座框抬起翻正，再沿后侧卡位放入背板。','抬出背板。','翻正时让四脚同时落地。',[back],'slide-track',[0,.245,-.42]);
stage('安装左侧扶手','让左扶手两片定位舌卡入座框。','扶住左扶手向上拔出。','插片顺着座框内侧滑入。',[arms[0]],'slide-track');
stage('安装右侧扶手','对准右侧卡位，扶正窄扶手插入。','抬出右扶手。','前缘齐平。',[arms[1]],'slide-track');
stage('固定左侧框','从内侧将两只旋钮拧入左扶手安装位。','托住左扶手，旋出旋钮。','用手交替旋紧。',knobs.slice(0,2),'screw');
stage('固定右侧框','装入对侧旋钮，确认左右扶手均稳固。','拧下右侧两只旋钮。','肩面压紧但不挤皱织物。',knobs.slice(2),'screw');
stage('铺平宽座垫','将两块宽座垫后缘送近背板，依次放下。','从前端托起座垫并向前抽出。','两块座垫的前滚边对齐。',seats,'snap');
stage('放好大靠枕','将两只大靠枕并排倚向低背。','提起大靠枕。','枕底由座垫承托。',backs,'snap');
stage('摆好小抱枕','将小枕斜放于两只大靠枕前方。','收起小抱枕。','角部朝上并舒展。',throws,'snap');

const prepGuide:PrepGuide={
  people:'2 人配合翻转长座框', floorSpace:'预留 400 × 440 cm 地面，用于分排摆放软包及五金。',
  tools:[{id:'mat',name:'厚铺毯',iconKind:'panel',required:true,workaround:'可将整张纸箱展开垫平。'}],
  checklist:inventory(), unpackCameraPos:[3.25,4.50,4.50],unpackCameraTarget:[0,.09,-.12],
  unpackCallouts:inventory().map(item=>({id:item.code,text:item.code,sub:item.name,
    pos:stock.get(item.code)![0].unpackPos!,partIds:item.partIds})),
};
export function buildSoderhamn(): FurnitureModelDefinition {
  return {meta:{id:'soderhamn',series:'SÖDERHAMN',cnName:'索德汉 三人沙发',articleNumber:'993.057.09',category:'sofa',categoryLabel:'沙发',
    dimensions:'186 × 99 × 83 cm',subtitle:'深座模块沙发',materialSummary:'织物、弹性织带、泡棉、镀铬钢',difficulty:'适中',estimatedMinutes:45,
    partCount:parts.filter(p=>p.category!=='hardware').length,hardwareCount:parts.filter(p=>p.category==='hardware').length,
    swatchHex:'#D5CFC5',floorRingRadius:1.38,tagline:'细镀铬脚托起绷带座框，两组大小靠枕叠放在宽深座面上。',defaultCameraPos:overview,defaultCameraTarget:target,
    heroCameraPos:[2.36,1.18,2.22],heroCameraTarget:target},parts,steps,prepGuide,buildTasks,buildParts};
}
