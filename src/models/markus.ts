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


type P3 = T.Vector3;
const point = (p: Vec3) => new T.Vector3(...p);

// Straight stock between constant-radius bends; interpolating all control points would bow the rails.
function bentTube(nodes: Vec3[], radius: number, bend: number) {
  const points = nodes.map(point);
  const path = new T.CurvePath<P3>();
  let prev = points[0];
  for (let i = 1; i < points.length - 1; i++) {
    const current = points[i];
    const incoming = points[i-1].clone().sub(current);
    const outgoing = points[i+1].clone().sub(current);
    const inset = Math.min(bend, incoming.length()*.42, outgoing.length()*.42);
    const a = current.clone().add(incoming.setLength(inset));
    const b = current.clone().add(outgoing.setLength(inset));
    path.add(new T.LineCurve3(prev,a));
    path.add(new T.QuadraticBezierCurve3(a,current,b));
    prev = b;
  }
  path.add(new T.LineCurve3(prev,points[points.length-1]));
  return new T.TubeGeometry(path, nodes.length*26, radius, 20, false);
}

function ring(outer: number, inner: number, height: number, sides = 40, socket = false) {
  const shape = new T.Shape();
  shape.absarc(0, 0, outer, 0, 2*pi, false);
  const bore = new T.Path();
  const count = socket ? 6 : sides;
  for (let i=0; i<=count; i++) {
    const angle = -2*pi*i/count;
    const x = inner*Math.cos(angle), y = inner*Math.sin(angle);
    if (i === 0) bore.moveTo(x,y); else bore.lineTo(x,y);
  }
  shape.holes.push(bore);
  return new T.ExtrudeGeometry(shape,{depth:height,bevelEnabled:false,curveSegments:20})
    .rotateX(-pi/2).translate(0,-height/2,0);
}

function threadedShaft(draw: Draw, length: number, radius: number, metal: T.MeshStandardMaterial) {
  draw(new T.CylinderGeometry(radius*.85,radius*.85,length,18),metal,[0,length/2,0]);
  const turns = Math.round(length/.0025);
  const helix = Array.from({length:turns*12+1},(_,i)=>new T.Vector3(
    radius*Math.cos(i*pi/6),length*i/(turns*12),radius*Math.sin(i*pi/6)));
  draw(new T.TubeGeometry(new T.CatmullRomCurve3(helix),turns*12,.00045,6,false),metal);
}

function prep(floorSpace:string, tools:PrepGuide['tools'], camera:Vec3, center:Vec3):PrepGuide {
  const checklist=inventory();
  return {floorSpace,tools,people:'1 人',checklist,unpackCameraPos:camera,unpackCameraTarget:center,
    unpackCallouts:checklist.map(row=>({id:row.code,text:row.code,sub:row.name,
      pos:stock.get(row.code)![0].unpackPos!,partIds:row.partIds}))};
}


function rounded(w:number,h:number,d:number,r:number) {
  return new RoundedBoxGeometry(w,h,d,5,r);
}
const silver=finish(0xb9bdbe,.31,.68), recess=finish(0x383b3c,.73);
function screw(code:string,id:string,pos:Vec3,rot:Vec3,explode:Vec3,flat:Vec3,length:number) {
  const p=part(code,id,'hardware','内六角固定螺栓','Socket head bolt','M6 × '+Math.round(length*1000)+' mm','镀锌钢','bolt',
    pos,rot,explode,flat,[pi/2,0,0],draw=>{
      draw(ring(.0064,.0028,.004,32,true),silver,[0,-.002,0]);
      draw(new T.CylinderGeometry(.0032,.0032,.0008,16),recess,[0,-.0006,0]);
      draw(ring(.009,.0032,.0012),silver,[0,.0006,0]);
      threadedShaft(draw,length,.003,silver);
    });
  p.screwAxis='y';
  p.approachOffset=new T.Vector3(0,-.07,0).applyEuler(new T.Euler(...rot)).toArray();
  return p;
}
function tube(points:Vec3[],radius:number,closed=false) {
  return new T.TubeGeometry(new T.CatmullRomCurve3(points.map(point),closed),closed?120:84,radius,12,closed);
}
function cord(w:number,d:number,y:number,r:number) {
  const points:Vec3[]=[];
  for(const [cx,cz,angle] of [[w/2-r,d/2-r,0],[-w/2+r,d/2-r,pi/2],[-w/2+r,-d/2+r,pi],[w/2-r,-d/2+r,3*pi/2]]) {
    for(let i=0;i<=7;i++) points.push([cx+r*Math.cos(angle+i*pi/14),y,cz+r*Math.sin(angle+i*pi/14)]);
  }
  return tube(points,.002,true);
}
const allen={id:'key',name:'内六角扳手',iconKind:'allen-key',required:true,workaround:'可用匹配螺栓内孔的手动内六角批头。'};

const target:Vec3=[0,.70,0],overview:Vec3=[1.24,1.11,1.70];
const inverted={pos:[0,.224,0] as Vec3,rot:[pi,0,0] as Vec3};
const alloy=finish(0x626465,.39,.59), steel=finish(0x393b3c,.41,.45), tread=finish(0x303132,.88);
const cover=finish(0x555550,.86), fabric=finish(0xc4b79e,.97), seam=finish(0x9d8f79,.96);
const meshYarn=finish(0x696761,.96);
const ticks=[0,1,2,3,4].map(i=>2*pi*i/5+.19);
function polar(r:number,y:number,a:number):Vec3 {return [r*Math.sin(a),y,r*Math.cos(a)];}

function spoke() {
  // Elliptical sections preserve the raised ridge and flatten toward each wheel socket.
  const profile=[[.024,.176,.036,.030],[.060,.168,.030,.023],[.135,.142,.024,.017],
    [.251,.107,.019,.012],[.299,.099,.018,.012],[.317,.099,.015,.013]];
  const points:number[]=[],indices:number[]=[];
  profile.forEach(([r,y,w,h],j)=>{
    for(let i=0;i<=20;i++){
      const a=i*2*pi/20;
      points.push(w*Math.cos(a),y-.16+h*Math.sin(a),r);
      if(i&&j){const k=j*21+i;indices.push(k-22,k-21,k,k-22,k,k-1);}
    }
  });
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  g.setIndex(indices);g.computeVertexNormals();return g;
}
const base=part('A','star-base','frame','五星铝合金底座','Five-star base','约 Ø660 mm','铸铝合金','rail-pair',
  [0,.16,0],zero,[0,-.09,.10],[-.83,.081,-.22],zero,draw=>{
    draw(ring(.048,.024,.084),alloy,[0,.020,0]);
    for(const a of ticks){
      draw(spoke(),alloy,zero,[0,a,0]);
      draw(ring(.017,.0058,.034),alloy,polar(.313,-.064,a));
    }
  });
const wheels=ticks.map((a,i)=>{
  const p=part('B','caster-'+i,'hardware','双轮脚轮','Twin-wheel caster','Ø60 mm 双轮','尼龙、钢','wheel',
    polar(.313,.076,a),[0,a,0],polar(.105,-.15,a),[-1+i*.086,.076,.27],zero,draw=>{
      draw(new T.CylinderGeometry(.0054,.0054,.029,20),silver,[0,.013,0]);
      draw(new T.TorusGeometry(.0055,.0008,8,24).rotateX(pi/2),silver,[0,.022,0]);
      draw(rounded(.027,.040,.043,.008),steel,[0,-.020,.009]);
      for(const x of [-.016,.016]){
        const center:Vec3=[x,-.046,.017];
        draw(new T.CylinderGeometry(.03,.03,.014,36).rotateZ(pi/2),tread,center);
        draw(new T.CylinderGeometry(.017,.017,.015,28).rotateZ(pi/2),cover,center);
        draw(new T.CylinderGeometry(.006,.006,.016,20).rotateZ(pi/2),steel,center);
      }
    });return p;
});
const lift=part('C','gas-lift','leg','气压升降柱','Gas lift','Ø50 mm 气压柱','钢、塑料护套','leg',
  [0,.287,0],zero,[0,.20,.08],[-.32,.029,.25],[pi/2,0,0],draw=>{
    draw(new T.CylinderGeometry(.0229,.020,.164,32),steel,[0,-.058,0]);
    draw(new T.CylinderGeometry(.025,.028,.106,36),cover,[0,-.022,0]);
    draw(new T.CylinderGeometry(.021,.023,.085,36),cover,[0,.039,0]);
    draw(new T.CylinderGeometry(.014,.014,.081,32),silver,[0,.095,0]);
    draw(new T.CylinderGeometry(.011,.013,.030,24),steel,[0,.139,0]);
  });
const mech=part('D','mechanism','frame','倾仰锁定底盘','Tilt mechanism','330 × 260 mm','涂层钢','panel',
  [0,.45,0],zero,[0,.21,-.15],[-.24,.066,-.29],zero,draw=>{
    draw(rounded(.190,.060,.218,.017),steel,[0,-.004,0]);
    draw(new T.CylinderGeometry(.029,.024,.047,28),cover,[0,-.034,0]);
    draw(new T.CylinderGeometry(.032,.029,.048,28),tread,[0,-.041,.071]);
    for(const x of [-.125,.125]){
      draw(rounded(.041,.014,.255,.006),steel,[x,.017,0]);
      draw(rounded(.064,.031,.14,.009),steel,[x*.80,.004,0]);
    }
    for(const s of [-1,1]){
      draw(bentTube([[s*.08,-.013,.037],[s*.19,-.025,.05],[s*.22,-.005,.098]],.005,.018),silver);
      draw(rounded(.037,.016,.069,.008),cover,[s*.223,-.005,.108],[0,s*.25,0]);
    }
  });
const seatPos:Vec3=[0,.53,.020];
const seat=part('E','seat','panel','厚软包座垫','Padded seat','530 × 490 × 105 mm','织物、泡棉、底板','panel',
  seatPos,zero,[0,.31,.16],[.30,.06,-.28],zero,draw=>{
    draw(rounded(.508,.035,.473,.016),cover,[0,-.040,0]);
    draw(rounded(.530,.098,.490,.047),fabric,[0,.001,0]);
    draw(cord(.518,.477,.027,.056),seam);
  });
const plateBolts:PartSpec[]=[];
for(const x of [-.125,.125])for(const z of [-.105,.105]){
  const i=plateBolts.length;
  plateBolts.push(screw('F','plate-bolt-'+i,[x,.459,z],zero,[x,-.19,z],[.05+i*.05,.009,.17],.030));
}
const arms:PartSpec[]=[],armBolts:PartSpec[]=[];
for(const [i,s] of [-1,1].entries()){
  const a=part('G','arm-'+i,'frame','弧形黑钢扶手','Curved steel armrest','320 × 235 mm','涂层钢、软质扶手面','rail-pair',
    [s*.264,.516,.012],zero,[s*.24,.05,.035],[.68+i*.29,.073,-.22],[0,0,-pi/2],draw=>{
      const curve:Vec3[]=[[s*-.036,-.012,-.140],[s*.015,.005,-.125],[s*.042,.092,-.090],
        [s*.048,.190,-.043],[s*.045,.210,.031],[s*.036,.203,.124],[s*.026,.178,.149],
        [s*.013,.073,.127],[s*-.010,.004,.099],[s*-.036,-.012,.090]];
      draw(tube(curve,.014),steel);
      draw(rounded(.059,.029,.235,.014),cover,[s*.043,.208,.047],[.04,0,0]);
      draw(rounded(.072,.014,.290,.006),steel,[-s*.034,-.019,-.025]);
    });arms.push(a);
  for(const z of [-.105,.095]){
    armBolts.push(screw('H','arm-bolt-'+armBolts.length,[s*.228,.488,z],zero,[s*.16,-.09,z],
      [.32+armBolts.length*.05,.009,.16],.024));
  }
}

// A slightly convex lumbar zone gives way to a reclined upper back and a narrower crown.
function backPoint(u:number,t:number):Vec3 {
  const w=.184+.045*Math.sin(pi*t)**.8+.012*Math.sin(2*pi*t);
  return [u*w,.023+.813*t-.025*Math.abs(u)**5*t**5,
    -.102*t+.034*Math.exp(-((t-.23)**2)/.027)+.034*u*u];
}
function wovenPanel(){
  const verts:number[]=[],idx:number[]=[];
  const ribbon=(along:boolean,v:number,half:number)=>{
    const start=verts.length/3;
    for(let j=0;j<=30;j++){
      const q=j/30;
      for(const k of [-1,1])verts.push(...(along?backPoint(2*q-1,v+k*half):backPoint(v+k*half,q)));
      if(j){const n=start+j*2;idx.push(n-2,n-1,n,n,n-1,n+1);}
    }
  };
  for(let n=1;n<96;n++)ribbon(true,n/96,.0017);
  for(let n=1;n<76;n++)ribbon(false,2*n/76-1,.0035);
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(verts,3));
  g.setIndex(idx);g.computeVertexNormals();return g;
}
meshYarn.side=T.DoubleSide;
const back=part('I','mesh-back','frame','网布高靠背与软头枕','Mesh back with headrest','约 465 × 880 mm','张紧网布、钢、软包头枕','armchair',
  [0,.522,-.220],zero,[0,.20,-.26],[.18,.156,.30],[pi/2,0,0],draw=>{
    draw(wovenPanel(),meshYarn);
    const rim:Vec3[]=[];
    for(let j=0;j<24;j++)rim.push(backPoint(-1,j/24));
    for(let j=0;j<24;j++)rim.push(backPoint(-1+2*j/24,1));
    for(let j=0;j<24;j++)rim.push(backPoint(1,1-j/24));
    for(let j=0;j<24;j++)rim.push(backPoint(1-2*j/24,0));
    draw(tube(rim,.012,true),steel);
    draw(rounded(.349,.128,.067,.031),fabric,[0,.814,-.080],[-.12,0,0]);
    draw(rounded(.326,.085,.030,.014),cover,[0,.213,.013]);
    for(const x of [-.071,.071]){
      draw(bentTube([[x,-.049,.117],[x,-.049,.005],[x,-.013,-.017],[x,.146,.008]],.015,.021),steel);
      draw(rounded(.039,.013,.143,.006),steel,[x,-.05,.084]);
    }
  });
const backBolts=[-.071,.071].map((x,i)=>screw('J','back-bolt-'+i,[x,.464,-.140],zero,[x,-.14,-.16],[.62+i*.055,.009,.17],.032));

const a=stage('倒放五星底座','将底座中央轮毂垫在厚毯上，五个轮孔朝上。','收起五星底座','托住中央轮毂翻回正面。',[base],false,
  {caution:{icon:'protect',text:'给铝合金支臂留出空间，避免刮伤表面。'}});
task(a,'放稳五星脚',[base],'snap');
const b=stage('压入五颗双轮脚轮','握住轮座，将钢杆沿孔轴压到底，轻拉确认卡簧已卡入。',
  '拔下脚轮','托住支臂，握轮座沿轴直拔。',wheels,false,
  {loupe:{kind:'shelf-pin',anchorPos:wheels[0].assembledPos,caption:'卡簧完全进入轮孔'}});
task(b,'压入第一侧三颗脚轮',wheels.slice(0,3),'click-latch');task(b,'压入余下两颗脚轮',wheels.slice(3),'click-latch');
const c=stage('翻正底座，落入气压柱','让五颗轮子全部落地，将升降柱粗端竖直插进中心锥孔。',
  '分离升降柱与底座','扶住轮毂，将柱体与底座沿锥面分离。',[lift],true,
  {caution:{icon:'align',text:'拿取时握柱体，勿按压顶端阀针或拆开气压柱。'}});
lift.approachOffset=[0,.16,0];task(c,'插入升降柱',[lift],'snap');
const d=stage('落下倾仰底盘','将底盘前端的张力旋钮朝前，使底部圆孔垂直套到柱顶。',
  '分离机械底盘','托住底盘两侧，沿升降柱轴线提起。',[mech],true);
mech.approachOffset=[0,.10,0];task(d,'对正倾仰底盘',[mech],'snap');
const e=stage('对正软包座垫','座面前缘朝向张力旋钮，把四个底孔落在底盘支耳上。',
  '取走座垫','确认底盘螺栓均已退出，再托起座垫。',[seat],true);
seat.approachOffset=[0,.13,0];task(e,'放置软包座垫',[seat],'snap');
const f=stage('从底部对角锁紧座垫','四颗长螺栓先带入螺纹，从座垫下方对角拧紧。',
  '卸开座垫连接','扶住座面，轮流退出四颗螺栓。',plateBolts,true,
  {usesAllenKey:true,loupe:{kind:'cam-bolt',anchorPos:plateBolts[0].assembledPos,caption:'装配顺序为支耳、座板螺纹孔'}});
task(f,'紧固第一对对角螺栓',[plateBolts[0],plateBolts[3]],'screw');
task(f,'紧固第二对对角螺栓',[plateBolts[1],plateBolts[2]],'screw');
const g=stage('对齐左右弧形扶手','扶手软面朝上，将短安装板贴入座垫两侧底面。',
  '取走两侧扶手','托住弯管，将扶手向两侧移开。',arms,true);
arms.forEach((p,i)=>{p.approachOffset=[i===0?-.10:.10,-.03,0];task(g,'放好'+(i===0?'左':'右')+'扶手',[p],'snap');});
const h=stage('固定两侧扶手','每侧拧入前后两枚短螺栓，扶手底板贴实后拧紧。',
  '松开扶手螺栓','握住扶手上端，逐侧退出螺栓。',armBolts,true,{usesAllenKey:true});
task(h,'固定左侧扶手',armBolts.slice(0,2),'screw');task(h,'固定右侧扶手',armBolts.slice(2),'screw');
const ii=stage('插入高背支架','将带头枕的网背立在座后，两根底部支架沿座垫后缘滑入。','移开网背','一手托住高背，另一手引导支架退出。',[back],true);
back.approachOffset=[0,0,-.14];task(ii,'接入高背支架',[back],'snap');
const j=stage('锁紧高背连接','从座后下方把两颗螺栓交替拧紧，轻推靠背确认连接稳固。',
  '释放靠背连接','扶稳高背后交替旋出两颗后部螺栓。',backBolts,true,{usesAllenKey:true,
    loupe:{kind:'cam-bolt',anchorPos:backBolts[0].assembledPos,caption:'螺栓贯穿后连接片'},
    caution:{icon:'align',text:'全部连接锁紧后再试坐或释放倾仰锁。'}});
task(j,'锁紧高背支架',backBolts,'screw');
export const markusModel:FurnitureModelDefinition={
  meta:{id:'ikea-00588793',series:'MARKUS',cnName:'马库斯 办公椅',articleNumber:'005.887.93',category:'chair',categoryLabel:'办公椅',
    subtitle:'高背网布倾仰办公椅',dimensions:'70 × 70 × 140 cm',materialSummary:'铝合金五星脚、钢、网布与软包',
    difficulty:'适中',estimatedMinutes:30,partCount:7,hardwareCount:15,tagline:'张紧的网背沿腰部弯起，一直延伸到软包头枕。',
    swatchHex:'#D3C4AD',floorRingRadius:.47,defaultCameraPos:overview,defaultCameraTarget:target,
    heroCameraPos:[1.17,1.07,1.57],heroCameraTarget:target},parts,steps,buildTasks,buildParts,
  prepGuide:prep('留出 240 × 190 cm，给网背预留平放位置。',[allen],[1.7,2.65,2.85],[-.07,.13,.24]),
};
