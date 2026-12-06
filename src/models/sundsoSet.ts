import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createStudioMaterialPalette, finalizeBuiltPart, type StudioMaterialPalette, type StudioSurfaceKey } from '../three/materials';
import type { BuildTask, BuildInteractionKind, BuiltPartObject, FurnitureModelDefinition, PartSpec, PrepGuide, StepSpec, Vec3 } from '../types/furniture';

const zero: Vec3 = [0, 0, 0];
const quarter = Math.PI / 2;
const signs = [-1, 1] as const;
type Piece = { geometry: THREE.BufferGeometry; finish: StudioSurfaceKey };
type Factory = (id: string, p: StudioMaterialPalette) => BuiltPartObject;
const parts: PartSpec[] = [], steps: StepSpec[] = [], buildTasks: BuildTask[] = [];
const builders = new Map<string, Factory>();

function block(w:number, h:number, d:number, pos:Vec3, finish:StudioSurfaceKey, bevel=.002): Piece {
  return {geometry:new RoundedBoxGeometry(w,h,d,2,Math.min(bevel,w/3,h/3,d/3)).translate(...pos),finish};
}
function bar(from:Vec3,to:Vec3,width:number,depth:number,finish:StudioSurfaceKey):Piece {
  const a=new THREE.Vector3(...from), b=new THREE.Vector3(...to);
  const geometry=block(width,a.distanceTo(b),depth,zero,finish).geometry;
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),b.clone().sub(a).normalize()));
  return {geometry:geometry.translate(...a.lerp(b,.5).toArray()),finish};
}
function object(make:()=>Piece[], wood=false):Factory {
  return (id,p)=>{
    const group=new THREE.Group(), meshes:THREE.Mesh[]=[], edges:THREE.LineSegments[]=[];
    for(const {geometry,finish} of make()){
      const mat=p[finish].clone();
      customize(mat,finish);
      const mesh=new THREE.Mesh(geometry,mat), outline=new THREE.LineSegments(new THREE.EdgesGeometry(geometry,40),p.edge.clone());
      mesh.castShadow=mesh.receiveShadow=true; group.add(mesh,outline); meshes.push(mesh);edges.push(outline);
    }
    return finalizeBuiltPart(id,{group,meshes,edges},wood);
  };
}
function part(code:string,key:string,name:string,dim:string,category:PartSpec['category'],material:string,icon:string,
  pos:Vec3,offset:Vec3,unpack:Vec3,flat:Vec3,make:Factory,extra:Partial<PartSpec>={}):PartSpec {
  const id=prefix+'-'+key;
  const spec:PartSpec={id,name,enName:key.replace(/-/g,' '),dimensions:dim,specDetail:dim,material,category,partCode:code,
    iconKind:icon,assembledPos:pos,assembledRot:zero,explodeOffset:offset,approachOffset:offset.map(n=>n*.7) as Vec3,
    unpackPos:unpack,unpackRot:flat,stepIndex:steps.length,tip:'',disassembleTip:'',...extra};
  parts.push(spec);builders.set(id,make);return spec;
}
const ids=(ps:PartSpec[])=>ps.map(p=>p.id);
type Focus = { kind: NonNullable<StepSpec['loupe']>['kind']; at:Vec3; detail:string };
function step(title:string,tip:string,reverse:string,ps:PartSpec[],focus:Focus,caution:NonNullable<StepSpec['caution']>,{calloutPositions={},...extra}:Partial<StepSpec> & {calloutPositions?:Record<string,Vec3>}={}){
  const codes=[...new Set(ps.map(p=>p.partCode!))], groups=codes.map(c=>ps.filter(p=>p.partCode===c));
  const needs=groups.map(g=>({code:g[0].partCode,name:g[0].name,iconKind:g[0].iconKind!,spec:g[0].dimensions,qty:String(g.length),highlightPartIds:ids(g)}));
  const hw=ps.filter(p=>p.category==='hardware'), badge=hw.length ? hw : groups[0];
  ps.forEach(p=>{p.tip=tip;p.disassembleTip=reverse;});
  steps.push({index:steps.length,title,tip,description:tip,disassembleTitle:reverse,disassembleTip:reverse,disassembleDescription:reverse,
    partIds:ids(ps),stagePose:{pos:zero,rot:zero},cameraPos:camera,cameraTarget:target,needItems:needs,
    callouts:groups.map(g=>({id:g[0].id,text:g[0].partCode+' × '+g.length,pos:calloutPositions[g[0].id] ?? g[0].assembledPos,partIds:ids(g)})),
    hardwareBadge:{iconKind:badge[0].iconKind!,count:badge.length,label:badge[0].name},
    hardwareSummary:needs.map(n=>n.name+' × '+n.qty).join(' · '),caution,
    loupe:{kind:focus.kind,anchorPos:focus.at,caption:focus.detail},...extra});
}
function action(ps:PartSpec[],interaction:BuildInteractionKind,label:string){
  buildTasks.push({id:ps[0].id+'-task',label,sublabel:ps[0].tip,primaryPartId:ps[0].id,partIds:ids(ps),
    guideStepIndex:ps[0].stepIndex,interaction,needsAlignment:interaction==='snap'});
}
function preparation(space:string,people:string,view:Vec3,aim:Vec3,tools:PrepGuide['tools']):PrepGuide {
  const checklist=[...new Set(parts.map(p=>p.partCode!))].map(code=>{
    const group=parts.filter(p=>p.partCode===code),first=group[0];
    return {id:code,code,name:first.name,spec:first.dimensions,qty:group.length,iconKind:first.iconKind!,partIds:ids(group),isHardware:first.category==='hardware'};
  });
  return {floorSpace:space,people,unpackCameraPos:view,unpackCameraTarget:aim,tools,checklist,
    unpackCallouts:checklist.map(row=>({id:row.id,text:row.code,pos:parts.find(p=>p.id===row.partIds[0])!.unpackPos!,partIds:row.partIds}))};
}
function buildParts(){
  const palette=createStudioMaterialPalette();
  return new Map(parts.map(p=>[p.id,builders.get(p.id)!(p.id,palette)]));
}

const prefix='sundso-set',steel='灰绿色户外烤漆钢';
const camera:Vec3=[1.88,1.41,2.35],target:Vec3=[0,.39,0];
const inverted={pos:[0,.74,0] as Vec3,rot:[Math.PI,0,0] as Vec3};
function customize(mat:THREE.MeshStandardMaterial,finish:StudioSurfaceKey){
  if(finish==='matteSage'){mat.color.setHex(0x879780);mat.roughness=.42;mat.metalness=.34;}
}
function strip(from:Vec3,to:Vec3,w=.021,d=.012):Piece {return bar(from,to,w,d,'matteSage');}
function pin(thick:number,r:number):Piece {
  return {geometry:new THREE.CylinderGeometry(r,r,thick,28).rotateZ(quarter),finish:'steel'};
}
function rivet():Piece[] {
  const head=pin(.003,.010);head.geometry.translate(-.014,0,0);
  const washer=pin(.002,.011);washer.geometry.translate(.014,0,0);
  return [pin(.030,.0045),head,washer];
}
// The folded edge is pressed below the sheet, leaving the top surface uninterrupted.
const top=part('A','enamel-top','翻边钢桌面','65 × 65 cm','panel',steel,'panel-wide',[0,.737,0],[0,.22,0],
  [-.88,.025,-1.06],zero,object(()=>[
    block(.65,.006,.65,zero,'matteSage',.003),
    ...signs.flatMap(s=>[block(.64,.020,.007,[0,-.011,s*.319],'matteSage'),block(.007,.020,.629,[s*.319,-.011,0],'matteSage'),
      block(.028,.023,.43,[s*.235,-.015,0],'matteSage')])]));
step('倒放翻边桌面','桌面正面贴住软垫，两条平行的底部滑槽朝上。','托住翻边，将桌面放回保护纸。',[top],
  {kind:'wall-bracket',at:[-.235,.723,.15],detail:'桌底滑槽与钢架上端相接'},{icon:'protect',text:'留出翻转空间，避免烤漆边擦过硬地。'},{stagePose:inverted});
action([top],'snap','倒放翻边桌面');
const pivot=.365;
function tableBow(outer:boolean):Piece[]{
  const w=outer?.249:.229,dir=outer?1:-1;
  const members:Piece[]=[strip([-w,.354,-dir*.214],[w,.354,-dir*.214],.018,.021)];
  for(const s of signs){
    members.push(strip([s*w,-.355,dir*.214],[s*w,.355,-dir*.214],.018,.024),
      block(.024,.015,.032,[s*w,-.357,dir*.214],'rubber'));
  }
  if(outer)members.push(strip([-w,-.21,dir*.126],[w,-.21,dir*.126],.013,.017));
  return members;
}
const frames=[true,false].map((outer,i)=>part(outer?'B':'C',outer?'outer-bow':'inner-bow',outer?'桌外折架':'桌内折架','72 × 50 cm','frame',steel,'panel-tall',
  [0,pivot,0],[(outer?-1:1)*.15,-.09,0],[-.12+i*.62,.28,-1.09],[quarter,0,0],object(()=>tableBow(outer))));
const foldedFrame={pos:frames[1].assembledPos,rot:[-1.03,0,0] as Vec3};
step('叠合内外两片折架','先展开较宽的外架，将窄架套在里面，中心轴孔朝向彼此。','支住两片架子，靠拢成便于收纳的角度。',frames,
  {kind:'wall-bracket',at:[-.239,pivot,0],detail:'窄架摆在宽架内侧，中心孔同轴'},{icon:'align',text:'抬架时抓住横杆，手不要伸进交叉处。'},
  {calloutPositions:{[frames[0].id]:[-.249,pivot,0],[frames[1].id]:[.229,pivot,0]},
   stagePose:inverted,partOverrides:{[top.id]:{pos:top.assembledPos,rot:zero},[frames[0].id]:{pos:frames[0].assembledPos,rot:zero},[frames[1].id]:foldedFrame}});
action(frames,'snap','嵌合内外折架');
const pivotPins=signs.map((s,i)=>part('D','table-pivot-'+i,'桌架枢轴销','Ø 9 × 30 mm','hardware','镀锌钢','shelf-pin',
  [s*.239,pivot,0],[s*.11,0,0],[.36+i*.075,.011,.99],zero,object(rivet)));
step('打开桌架并扣入枢轴','让内架绕交叉点张开，将两侧轴销压入同轴孔并扣好止退垫。','托住内架，松开止退垫，将折架靠拢。',pivotPins,
  {kind:'shelf-pin',at:pivotPins[0].assembledPos,detail:'止退垫靠紧外侧钢带'},{icon:'align',text:'折架张开时，手始终放在交叉点之外。'},{stagePose:inverted});
action(pivotPins,'click-latch','扣紧两侧枢轴');
const locks=signs.map((s,i)=>part('E','table-lock-'+i,'桌底止动扣','42 × 22 mm','hardware','钢与塑料','wall-bracket',
  [s*.235,.713,.214],[0,-.09,.07],[.55+i*.09,.015,.99],zero,object(()=>[
    block(.032,.004,.041,zero,'steel'),block(.025,.012,.012,[0,-.007,.012],'matteSage'),
    block(.018,.014,.010,[0,-.008,-.011],'rubber')])));
step('扣住桌底止动件','推上两处止动扣，让横杆卡在桌底轨道末端。扣稳后将桌子翻正。','双手托住桌面后再松开止动扣。',locks,
  {kind:'wall-bracket',at:locks[0].assembledPos,detail:'横杆应落在止动舌后面'},{icon:'align',text:'确认两个止动件都已扣住，再翻正桌子。'},{stagePose:inverted});
action(locks,'click-latch','锁住桌底滑槽');

const centers=[-.645,.645], chairYaw=[quarter,-quarter], seatH=.449, hub=.236;
// Chair components are made in a forward-facing local frame and turned inward as a pair.
function atChair(i:number,l:Vec3):Vec3 {
  const p=new THREE.Vector3(...l).applyAxisAngle(new THREE.Vector3(0,1,0),chairYaw[i]);
  return [p.x+centers[i],p.y,p.z];
}
function chairBow(back:boolean):Piece[]{
  const w=back?.176:.160, dir=back?1:-1;
  const m:Piece[]=[];
  for(const s of signs){
    m.push(strip([s*w,-.227,dir*.176],[s*w,.216,-dir*.168],.017,.020),
      block(.023,.016,.026,[s*w,-.228,dir*.176],'rubber'));
    if(back)m.push(strip([s*w,.208,-.164],[s*w,.557,-.224],.016,.019));
  }
  m.push(strip([-w,.211,-dir*.166],[w,.211,-dir*.166],.017,.020));
  if(!back)m.push(strip([-w,-.166,-.128],[w,-.166,-.128],.012,.014));
  return m;
}
const backFrames=centers.map((x,i)=>part('F','chair-back-frame-'+i,'带靠背立柱的外椅架','79 × 37 cm','frame',steel,'panel-tall',
  [x,hub,0],[(i?1:-1)*.16,.06,0],[-1.02+i*.50,.205,-.03],[quarter,0,0],object(()=>chairBow(true)),{assembledRot:[0,chairYaw[i],0]}));
step('摆开带靠背的椅架','在餐桌两侧各立起一片高椅架，靠背向外，两个座位相对。','扶着上端收起高椅架。',backFrames,
  {kind:'wall-bracket',at:atChair(0,[-.176,.448,-.168]),detail:'高架的两根立柱向后延伸'},{icon:'align',text:'这时椅子尚未锁定，请手扶椅架。'});
action(backFrames,'snap','立起左右外椅架');
const innerFrames=centers.map((x,i)=>part('G','chair-inner-frame-'+i,'内折椅架','45 × 34 cm','frame',steel,'leg',
  [x,hub,0],[0,-.06,(i?1:-1)*.16],[.14+i*.46,.19,-.05],[quarter,0,0],object(()=>chairBow(false)),{assembledRot:[0,chairYaw[i],0]}));
step('展开内椅架','窄架放入宽架，从底部向前打开，四个椅脚形成稳定的支撑面。','托住横杆，将窄架向高架靠拢。',innerFrames,
  {kind:'wall-bracket',at:atChair(0,[.168,hub,0]),detail:'内外钢带在座面下方交叉'},{icon:'align',text:'展开椅子时抓横杆，避开两片钢带之间的夹点。'});
action(innerFrames,'snap','展开两片内椅架');
const chairPins=centers.flatMap((_,i)=>signs.map((s,j)=>part('H','chair-pin-'+i+j,'椅架枢轴销','Ø 9 × 30 mm','hardware','镀锌钢','shelf-pin',
  atChair(i,[s*.168,hub,0]),[0,.03,s*.12],[-.04+(i*2+j)*.077,.011,.99],zero,object(rivet),{assembledRot:[0,chairYaw[i],0]})));
step('固定两侧椅轴','压入两只椅子交叉点处的轴销，让销端止退件就位。','托住两片椅架，依次松开止退件。',chairPins,
  {kind:'shelf-pin',at:chairPins[0].assembledPos,detail:'轴端垫圈应覆盖销孔'},{icon:'align',text:'每只椅子的两个枢轴都就位后再装椅面。'});
action(chairPins,'click-latch','扣入四枚椅架轴销');
function slats(back:boolean):Piece[]{
  const pieces:Piece[]=[],width=back?.37:.377,count=back?3:5,pitch=back?.048:.070;
  for(let k=0;k<count;k++){
    const offset=(k-(count-1)/2)*pitch;
    const slat=block(width,.010,pitch-.006,zero,'matteSage',.004);
    if(back)slat.geometry.rotateX(quarter-.16).translate(0,offset,-offset*.16);
    else slat.geometry.translate(0,-Math.pow(offset,2)*.10,offset);
    pieces.push(slat);
  }
  for(const s of signs)pieces.push(back?block(.014,.143,.012,[s*.156,0,-.009],'matteSage'):
    block(.015,.014,.338,[s*.150,-.009,0],'matteSage'));
  return pieces;
}
const seats=centers.map((_,i)=>part('I','seat-slats-'+i,'五条钢片座面','38 × 35 cm','panel',steel,'panel-wide',
  atChair(i,[0,seatH,0]),[0,.16,.03],[-.95+i*.44,.018,.78],zero,object(()=>slats(false)),{assembledRot:[0,chairYaw[i],0]}));
step('扣合两块钢片座面','先搭上座面后沿，再按下前沿，让下面的加强条靠实椅架横杆。','先释放前沿，再向上提起座面。',seats,
  {kind:'wall-bracket',at:atChair(0,[.15,seatH-.01,.16]),detail:'加强条与前横杆交叠'},{icon:'align',text:'座面仍可抬起时请重新检查卡接位置。'});
action(seats,'click-latch','扣合两把椅子的座面');
const backs=centers.map((_,i)=>part('J','back-slats-'+i,'三条钢片靠背','37 × 14 cm','panel',steel,'back-panel',
  atChair(i,[0,.716,-.208]),[(i?1:-1)*.12,.11,0],[.08+i*.44,.04,.65],[quarter,0,0],object(()=>slats(true)),{assembledRot:[0,chairYaw[i],0]}));
step('装上钢片靠背','靠背的加强条朝外，分别挂进高立柱上端的连接点。','同时抬起靠背两端脱离立柱。',backs,
  {kind:'wall-bracket',at:atChair(0,[-.176,.716,-.208]),detail:'左右挂点同高，钢片弧面朝座位'},{icon:'align',text:'两端均入位后，才可倚靠椅背。'});
action(backs,'snap','挂好左右靠背');

export const sundsoSetModel:FurnitureModelDefinition={
  meta:{id:'ikea-99573373',series:'SUNDSÖ',cnName:'苏恩索 桌子和两折叠椅',articleNumber:'995.733.73',category:'table',
    categoryLabel:'户外餐桌椅组合',dimensions:'65 × 65 × 74 cm',subtitle:'灰绿烤漆 · 折叠露台桌椅',materialSummary:'粉末涂层钢板与钢带、不锈钢色枢轴及塑料脚套',
    difficulty:'轻松',estimatedMinutes:20,partCount:parts.filter(p=>p.category!=='hardware').length,hardwareCount:parts.filter(p=>p.category==='hardware').length,
    tagline:'翻边方桌搭配两把钢片靠背椅，交叉折架在桌椅下方留出通透的空间。',swatchHex:'#879780',floorRingRadius:1.08,
    defaultCameraPos:camera,defaultCameraTarget:target,heroCameraPos:[1.33,1.15,1.96],heroCameraTarget:target},
  parts,steps,buildTasks,buildParts,prepGuide:preparation('约 2.6 × 2.7 米，留出折架转动空间','1 人，可请同伴扶住桌架',[.1,5.8,2.25],[0,0,-.12],[
    {id:'cloth',name:'防刮软垫',iconKind:'panel-wide',required:false,workaround:'可将外箱纸板摊平垫在漆面下。'},
    {id:'gloves',name:'作业手套',iconKind:'foot',required:false,workaround:'也可用干布握住横杆，手始终远离交叉铰点。'}])};
