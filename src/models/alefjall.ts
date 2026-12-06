import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createHexScrewGroup, createRoundedRectShape, createStudioMaterialPalette, finalizeBuiltPart, type StudioMaterialPalette } from '../three/materials';
import type { BuildInteractionKind, BuildTask, BuiltPartObject, FurnitureModelDefinition, PartSpec, PrepGuide, StepSpec, Vec3 } from '../types/furniture';

const zero: Vec3 = [0, 0, 0];
const quarter = Math.PI / 2;
const sides = [-1, 1] as const;
type Surface = 'matteWhite' | 'rubber' | 'steel' | 'metal' | 'terracotta' | 'matteCharcoal';
type Piece = { geo: THREE.BufferGeometry; surface: Surface };
type Maker = (palette: StudioMaterialPalette, id: string) => BuiltPartObject;
const entries: { spec: PartSpec; make: Maker }[] = [];
const steps: StepSpec[] = [];
const buildTasks: BuildTask[] = [];

function box(w: number, h: number, d: number, pos: Vec3 = zero, surface: Surface = 'matteWhite'): Piece {
  return { geo: new RoundedBoxGeometry(w, h, d, 2, Math.min(.003, w/4, h/4, d/4)).translate(...pos), surface };
}
function surfaceModel(pieces: () => Piece[]): Maker {
  return (palette, id) => {
    const group = new THREE.Group(), meshes: THREE.Mesh[] = [], edges: THREE.LineSegments[] = [];
    for (const {geo, surface} of pieces()) {
      const material = palette[surface].clone();
      if (surface === 'terracotta') { material.color.setHex(0xa96039); material.roughness = .47; }
      if (surface === 'steel') { material.color.setHex(0xc8bfb3); material.metalness = .67; material.roughness = .22; }
      const mesh = new THREE.Mesh(geo, material);
      mesh.castShadow = mesh.receiveShadow = true;
      const outline = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 42), palette.edge.clone());
      group.add(mesh, outline); meshes.push(mesh); edges.push(outline);
    }
    return finalizeBuiltPart(id, { group, meshes, edges }, false);
  };
}
function part(code: string, suffix: string, name: string, dimensions: string, category: PartSpec['category'], iconKind: string,
  assembledPos: Vec3, unpackPos: Vec3, unpackRot: Vec3, explodeOffset: Vec3, make: Maker, extra: Partial<PartSpec> = {}) {
  const id = 'alefjall-' + suffix;
  const spec: PartSpec = {id, partCode:code, enName:suffix.replace(/-/g, ' '), name, dimensions, specDetail:dimensions,
    category, material: category === 'panel' ? '焦糖棕真皮与泡棉' : '抛光金属', iconKind, stepIndex:steps.length,
    assembledPos, assembledRot:zero, unpackPos, unpackRot, explodeOffset, approachOffset:explodeOffset.map(v => v*.45) as Vec3,
    tip:'', disassembleTip:'', ...extra};
  entries.push({spec, make});
  return spec;
}


function step(title: string, description: string, reverse: string, ps: PartSpec[], extras: Partial<StepSpec> = {}) {
  const index = steps.length, flat = index < 2;
  const codes = [...new Set(ps.map(p => p.partCode!))];
  const anchor = (p: PartSpec): Vec3 => p.assembledPos;
  ps.forEach(p => { p.tip = description; p.disassembleTip = reverse; });
  steps.push({index, title, description, tip:description, disassembleTitle:reverse, disassembleDescription:reverse, disassembleTip:reverse,
    partIds:ps.map(p => p.id), hardwareSummary:codes.map(c => ps.find(p=>p.partCode===c)!.name + ' × ' + ps.filter(p=>p.partCode===c).length).join(' · '),
    stagePose:flat ? {pos:[0,.164,0], rot:[Math.PI,0,0]} : {pos:zero, rot:zero},
    cameraPos:flat ? [.95,1.04,1.06] : [1.15,1.09,1.34], cameraTarget:flat ? [0,.09,0] : [0,.47,0],
    needItems:codes.map(code => { const items = ps.filter(p=>p.partCode===code); return {code, name:items[0].name, iconKind:items[0].iconKind!,
      spec:items[0].dimensions, qty:String(items.length), highlightPartIds:items.map(p=>p.id)}; }),
    callouts:codes.map(code => {const items = ps.filter(p=>p.partCode===code); return {id:code, text:code+' × '+items.length, pos:anchor(items[0]), partIds:items.map(p=>p.id)};}),
    ...extras});
}
function task(ps: PartSpec[], interaction: BuildInteractionKind, label: string) {
  const first = ps[0];
  buildTasks.push({id:first.id+'-task', label, sublabel:first.tip, guideStepIndex:first.stepIndex, partIds:ps.map(p=>p.id),
    primaryPartId:first.id, interaction, needsAlignment:interaction==='snap', ...(interaction==='tap-hammer'?{tapCount:2}:{})});
}

function tube(a: Vec3,b: Vec3,r: number,surface: Surface='matteWhite'): Piece {
  const start=new THREE.Vector3(...a),end=new THREE.Vector3(...b);
  const geo=new THREE.CylinderGeometry(r,r,start.distanceTo(end),32);
  geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),end.clone().sub(start).normalize()));
  return {geo:geo.translate(...start.lerp(end,.5).toArray()),surface};
}
function lathe(profile: [number,number][], surface: Surface): Piece {
  return {geo:new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r,y)),48),surface};
}
function curve(points: Vec3[], radius: number, surface: Surface, closed=false): Piece {
  const path=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)),closed);
  return {geo:new THREE.TubeGeometry(path,Math.max(32,points.length*2),radius,10,closed),surface};
}
const spokes=Array.from({length:5},(_,i)=>2*Math.PI*i/5);
const base=part('A','star','抛光五星脚','约 60 cm','frame','panel',[0,.104,0],[-.56,.085,-.44],zero,[0,-.12,0],surfaceModel(()=>{
  const pieces=[lathe([[.023,.058],[.027,.060],[.044,.047],[.054,.022],[.049,.001],[.023,.006],[.023,.058]],'steel')];
  for(const a of spokes){
    const arm=new THREE.Shape();
    arm.moveTo(.022,.044);arm.bezierCurveTo(.10,.043,.185,.004,.287,-.018);
    arm.quadraticCurveTo(.299,-.02,.299,-.032);arm.lineTo(.284,-.041);
    arm.bezierCurveTo(.181,-.016,.092,.005,.027,.002);arm.closePath();
    const shaft=new THREE.ExtrudeGeometry(arm,{depth:.023,bevelSize:.003,bevelThickness:.003,bevelSegments:3,curveSegments:14}).translate(0,0,-.0115);
    shaft.rotateY(-a).scale(1.077,1,1.055);
    pieces.push({geo:shaft,surface:'steel'});
    const socket=lathe([[.005,-.042],[.011,-.042],[.013,-.035],[.012,-.018],[.005,-.018],[.005,-.042]],'steel');
    socket.geo.translate(.289*1.077*Math.cos(a),0,.289*1.055*Math.sin(a));
    pieces.push(socket);
  }
  return pieces;
}));
step('倒放五星脚','先让中心套筒的上缘朝下，五个轮孔向上。','取走五星脚。',[base]);
task([base],'snap','放稳五星脚');
const casters=spokes.map((a,i)=>part('B','caster-'+i,'压敏刹车双轮','Ø 52 mm','hardware','wheel',
  [.289*1.077*Math.cos(a)-.008*Math.sin(a),.026,.289*1.055*Math.sin(a)+.008*Math.cos(a)],[-.85+i*.115,.026,.11],zero,[.14*Math.cos(a),-.06,.14*Math.sin(a)],
  surfaceModel(()=>[
    ...sides.flatMap(s=>[tube([s*.006,0,0],[s*.022,0,0],.026,'rubber'),
      tube([s*.022,0,0],[s*.023,0,0],.019,'matteCharcoal')]),
    tube([-.015,0,0],[.015,0,0],.005,'steel'),box(.014,.025,.025,[0,.014,-.003],'matteCharcoal'),
    tube([0,.02,-.008],[0,.042,-.008],.011,'matteCharcoal'),
    tube([0,.042,-.008],[0,.056,-.008],.005,'steel')
  ]),{assembledRot:[0,-a,0],material:'橡胶、工程塑料与钢'}));
step('压入五只双轮','握轮座，将插杆垂直压入脚端，直到卡圈完全进入轮孔。','握紧轮座，沿插杆轴线拔出。',casters,
  {hardwareBadge:{iconKind:'wheel',count:5},loupe:{kind:'shelf-pin',anchorPos:casters[0].assembledPos,caption:'卡圈越过轮孔内的台阶'}});
task(casters.slice(0,3),'click-latch','扣入前三只双轮');task(casters.slice(3),'click-latch','扣入剩余两只双轮');
const lift=part('C','lift','镀铬气压升降杆','Ø 5 × 28 cm','leg','rail',[0,.14,0],[.20,.026,-.87],[quarter,0,0],[0,.13,0],
  surfaceModel(()=>[lathe([[0,-.026],[.022,-.026],[.025,.002],[.025,.148],[.023,.154],[.017,.154],[.017,.268],[.011,.274],[0,.274]],'steel'),
    lathe([[.017,.146],[.0255,.146],[.0255,.156],[.017,.158]],'rubber')]));
step('翻正底座，插入升降杆','把五轮底座翻正，升降杆粗端插入中心孔。','托住底座，将完整升降杆与锥座分离。',[lift],
  {caution:{icon:'protect',text:'握住气杆外管，勿敲击或拆开带压筒体。'}});
task([lift],'snap','插入气杆锥座');
const mechanism=part('D','tilt','倾仰底盘','30 × 22 cm','frame','panel',[0,.41,0],[.08,.066,-.40],zero,[0,.085,.12],surfaceModel(()=>[
  box(.23,.021,.21,[0,.009,0],'matteCharcoal'),box(.112,.042,.151,[0,-.016,0],'matteCharcoal'),
  ...sides.map(s=>box(.031,.021,.24,[s*.11,.013,0],'matteCharcoal')),
  tube([0,-.045,0],[0,.002,0],.03,'metal'),tube([-.082,-.016,-.038],[.082,-.016,-.038],.014,'steel'),
  curve([[.07,-.017,.01],[.13,-.018,.01],[.161,-.035,.026],[.187,-.036,.04]],.005,'steel'),
  box(.055,.012,.031,[.189,-.036,.04],'matteCharcoal'),tube([0,-.065,.068],[0,-.016,.068],.025,'rubber')
]));
step('套入倾仰底盘','将底盘中央锥套落在气杆上，调节柄朝右。','托住钢板两侧，把底盘从气杆锥端提起。',[mechanism]);
task([mechanism],'snap','放正底盘');

// Round the edges of a regularly tessellated box while keeping vertices across
// the entire leather face. The regular interior samples carry the tuft relief.
const buttons: [number,number][]=[];
for(const row of [-1,0,1]){
  const count=row===0?3:2;
  for(let i=0;i<count;i++) buttons.push([(i-(count-1)/2)*.148,row*.086]);
}
function backDepth(x:number,y:number,z:number) {
  const bend=.042*(x/.235)**2-.061*y;
  const weight=THREE.MathUtils.smoothstep(z,-.009,.022);
  const u=x/.148+y/.172,v=x/.148-y/.172;
  const crease=(n:number)=>Math.exp(-80*(n-Math.round(n))**2);
  const tuft=buttons.reduce((sum,[bx,by])=>sum+Math.exp(-((x-bx)**2+(y-by)**2)/.00033),0);
  return bend+z+weight*(.009-.004*(crease(u)+crease(v))-.012*tuft);
}
function cushion(back:boolean): Piece[] {
  const w=back?.472:.502,h=back?.368:.454,t=back?.069:.09;
  const geo=new THREE.BoxGeometry(1,1,1,72,64,10),attr=geo.getAttribute('position');
  const radius=.115, core=.5-radius;
  for(let i=0;i<attr.count;i++){
    const p=new THREE.Vector3().fromBufferAttribute(attr,i),c=p.clone().clampScalar(-core,core);
    p.sub(c).normalize().multiplyScalar(radius).add(c);
    const x=p.x*w,y=p.y*h;
    const z=back?backDepth(x,y,p.z*t):p.z*t-.010*Math.exp(-(x*x+y*y)/.016)*Math.max(0,p.z*2);
    attr.setXYZ(i,x,y,z);
  }
  geo.computeVertexNormals();
  const outline=createRoundedRectShape(w,h,back?.048:.049).getPoints(9);
  const path:Vec3[]=outline.slice(0,-1).map(p=>[p.x,p.y,back?backDepth(p.x,p.y,-.009):-.009]);
  const pieces:Piece[]=[{geo,surface:'terracotta'},curve(path,.0023,'terracotta',true)];
  if(back) for(const [x,y] of buttons){
    const button=new THREE.SphereGeometry(.007,16,10).scale(1,1,.42);
    pieces.push({geo:button.translate(x,y,backDepth(x,y,t/2)+.001),surface:'terracotta'});
  }
  return pieces;
}
const seat=part('E','seat','包边真皮坐垫','50 × 45 cm','panel','panel-wide',[0,.476,.012],[-.50,.048,.54],[-quarter,0,0],[0,.16,.11],
  surfaceModel(()=>[...cushion(false),
    box(.30,.255,.008,[0,0,-.042],'matteCharcoal'),
    ...sides.map(s=>box(.034,.119,.020,[s*.076,.150,-.040],'matteCharcoal'))
  ]),{assembledRot:[-quarter,0,0]});
step('落下真皮坐垫','把坐垫平放到底盘上，底板的四个螺孔对准钢板。','双手托住坐垫底面提起。',[seat]);
task([seat],'snap','对齐坐垫底孔');
function screws(code:string,name:string,sites:Vec3[],rotation:(p:Vec3)=>Vec3,axis:'x'|'y'|'z',row:number){
  const items=sites.map((p,i)=>part(code,code+'-bolt-'+i,'内六角螺栓','M6 × 24 mm','hardware','screw',p,
    [.34+i*.065,.007,.42+row*.082],[quarter,0,0],axis==='x'?[Math.sign(p[0])*.14,0,0]:axis==='z'?[0,0,-.13]:[0,-.10,0],
    (m,id)=>finalizeBuiltPart(id,createHexScrewGroup(.024,m.steel,m.socket,m.edge),false),{assembledRot:rotation(p),screwAxis:axis}));
  step('固定'+name,'先用手带入全部螺栓，再用内六角扳手交替拧紧。','扶住'+name+'，交替松开螺栓。',items,
    {hardwareBadge:{iconKind:'screw',count:items.length},usesAllenKey:true,loupe:{kind:'cam-bolt',anchorPos:items[0].assembledPos,caption:'扳手完全插入六角孔后再转动'}});
  task(items,'screw','锁紧'+name);
}
screws('F','坐垫底板',sides.flatMap(x=>sides.map(z=>[x*.11,.411,z*.089] as Vec3)),()=>zero,'y',0);
const arms=sides.map((s,i)=>part('G','arm-'+i,'曲管短扶手','约 28 × 23 cm','rail','rail',[s*.233,.47,0],
  [.19+i*.49,.014,.05],[0,0,s*quarter],[s*.19,.06,0],surfaceModel(()=>[
    curve([[0,0,.081],[s*.033,.025,.091],[s*.048,.121,.087],[s*.047,.178,.047],[s*.044,.181,-.111],[s*.042,.168,-.144]],.010,'steel'),
    box(.052,.028,.169,[s*.045,.185,-.036],'terracotta'),box(.025,.054,.092,[0,0,.076],'metal')
  ])));
step('安放曲管扶手','将扶手耳板贴到坐垫两侧，软包扶手朝上。','先托住软包扶手，再向侧面移开。',arms);
arms.forEach((p,i)=>task([p],'snap',i?'安放右扶手':'安放左扶手'));
screws('H','两侧扶手',sides.flatMap(x=>[.051,.101].map(z=>[x*.247,.465,z] as Vec3)),p=>[0,0,Math.sign(p[0])*quarter],'x',1);
const back=part('I','back','菱形拉扣弧背','47 × 37 cm','panel','panel-tall',[0,.766,-.183],[.09,.125,.54],[quarter,0,0],[0,.19,-.15],
  surfaceModel(()=>[...cushion(true),...sides.map(s=>curve([[s*.076,-.306,.12],[s*.076,-.317,.032],
    [s*.076,-.296,-.014],[s*.076,-.216,-.035],[s*.076,-.094,-.041]],.012,'steel')),
    box(.192,.062,.018,[0,-.114,-.038],'metal')]));
step('插入弧背支架','拉扣面朝坐垫，把两根弯管的下端推入座后的固定槽。','扶住靠背，把底部支架沿槽抽出。',[back]);
task([back],'slide-track','推入弧背支架');
screws('J','靠背支架',sides.map(s=>[s*.076,.461,-.204]),()=>[quarter,0,0],'z',2);
const parts=entries.map(e=>e.spec);
const checklist: PrepGuide['checklist']=[...new Set(parts.map(p=>p.partCode!))].map(code=>{
  const family=parts.filter(p=>p.partCode===code), first=family[0];
  return {id:code,code,name:first.name,spec:first.dimensions,qty:family.length,partIds:family.map(p=>p.id),
    iconKind:first.iconKind!,isHardware:first.category==='hardware'};
});
export const alefjallModel: FurnitureModelDefinition={
  meta:{id:'ikea-20419983',series:'ALEFJÄLL',cnName:'阿勒夫耶 办公椅',articleNumber:'204.199.83',category:'chair',categoryLabel:'办公转椅',
    dimensions:'64 × 64 × 95 cm',subtitle:'焦糖色真皮拉扣转椅',materialSummary:'真皮、泡棉、抛光金属与橡胶',
    difficulty:'适中',estimatedMinutes:35,tagline:'皮面沿菱形缝线收进拉扣，焦糖色弧背落在两根细弯管上。',
    swatchHex:'#a96039',floorRingRadius:.68,defaultCameraPos:[1.22,1.07,1.46],defaultCameraTarget:[0,.46,0],
    heroCameraPos:[1.02,.92,1.48],heroCameraTarget:[0,.50,0],
    partCount:parts.filter(p=>p.category!=='hardware').length,hardwareCount:parts.filter(p=>p.category==='hardware').length},
  parts,steps,buildTasks,
  prepGuide:{floorSpace:'约 2.4 × 2 米，铺软垫放置真皮零件',people:'1 人，抬起椅座时可请人扶稳底座',checklist,
    tools:[{id:'key',name:'内六角扳手',iconKind:'allen-key',required:true,workaround:'可换用与螺栓内孔贴合的手动内六角批头。'},
      {id:'pad',name:'防刮软垫',iconKind:'panel-wide',required:false,workaround:'可将包装纸箱摊平后垫在零件下方。'}],
    unpackCameraPos:[.12,3.35,1.10],unpackCameraTarget:[0,0,.05],
    unpackCallouts:checklist.map(item=>({id:item.id,text:item.code!,pos:parts.find(p=>p.id===item.partIds[0])!.unpackPos!,partIds:item.partIds}))},
  buildParts(){const palette=createStudioMaterialPalette(); return new Map(entries.map(({spec,make})=>[spec.id,make(palette,spec.id)]));}
};
