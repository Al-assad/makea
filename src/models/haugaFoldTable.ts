import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createStudioMaterialPalette, createHexScrewGroup, finalizeBuiltPart, type StudioMaterialPalette, type StudioSurfaceKey } from '../three/materials';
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
function bolt(length:number):Factory {
  return (id,p)=>finalizeBuiltPart(id,createHexScrewGroup(length,p.matteCharcoal,p.socket,p.edge),false);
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
function step(title:string,tip:string,reverse:string,ps:PartSpec[],focus:Focus,caution:NonNullable<StepSpec['caution']>,extra:Partial<StepSpec>={}){
  const codes=[...new Set(ps.map(p=>p.partCode!))], groups=codes.map(c=>ps.filter(p=>p.partCode===c));
  const needs=groups.map(g=>({code:g[0].partCode,name:g[0].name,iconKind:g[0].iconKind!,spec:g[0].dimensions,qty:String(g.length),highlightPartIds:ids(g)}));
  const hw=ps.filter(p=>p.category==='hardware'), badge=hw.length ? hw : groups[0];
  ps.forEach(p=>{p.tip=tip;p.disassembleTip=reverse;});
  steps.push({index:steps.length,title,tip,description:tip,disassembleTitle:reverse,disassembleTip:reverse,disassembleDescription:reverse,
    partIds:ids(ps),stagePose:{pos:zero,rot:zero},cameraPos:camera,cameraTarget:target,needItems:needs,
    callouts:groups.map(g=>({id:g[0].id,text:g[0].partCode+' × '+g.length,pos:g[0].assembledPos,partIds:ids(g)})),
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

const prefix='hauga-fold',white='暖白色漆面木材';
const camera:Vec3=[1.48,1.08,1.72],target:Vec3=[0,.38,0];
const inverted={pos:[0,.75,0] as Vec3,rot:[Math.PI,0,0] as Vec3};
function customize(mat:THREE.MeshStandardMaterial,finish:StudioSurfaceKey){
  if(finish==='matteWhite'){mat.color.setHex(0xf2eee4);mat.roughness=.55;}
}
const hingeX=.207,mainCenter=(-.545+hingeX)/2;
const main=part('A','main-top','固定桌面','75 × 74 × 2.4 cm','panel',white,'panel-wide',[mainCenter,.738,0],[0,.22,0],
  [-.61,.012,-.75],[Math.PI,0,0],object(()=>[block(.751,.024,.74,zero,'matteWhite',.004)],true));
step('倒放固定桌面','将固定桌面的正面朝下，预装合页的一侧朝向操作区。','双手托住桌面，对漆面加垫后收好。',[main],
  {kind:'wall-bracket',at:[hingeX,.726,-.19],detail:'折翼接在固定桌面的长边'},{icon:'protect',text:'在圆边漆面下垫上软布。'},{stagePose:inverted});
action([main],'snap','倒放固定桌面');

function leg(z:number):Piece[] {
  const s=new THREE.Shape(); s.moveTo(-.016,0);s.lineTo(.016,0);s.lineTo(.023,.48);
  s.lineTo(.023,.725);s.lineTo(-.023,.725);s.lineTo(-.023,.48);s.closePath();
  return [{geometry:new THREE.ExtrudeGeometry(s,{depth:.042,bevelEnabled:true,bevelSize:.001,bevelThickness:.001,bevelSegments:2})
    .translate(0,.003,z-.021),finish:'matteWhite'},block(.032,.002,.035,[0,.001,z],'rubber')];
}
// U-shaped upper cutouts leave the sliding members free to traverse the right end frame.
function slottedApron(): Piece {
  const outline=new THREE.Shape(), upper=.0335, bottom=-.0335, gap=.024;
  outline.moveTo(-.298,bottom);
  outline.lineTo(.298,bottom);
  outline.lineTo(.298,upper);
  for(const z of [.178,-.178]){
    outline.lineTo(z+gap,upper);
    outline.lineTo(z+gap,-.011);
    outline.lineTo(z-gap,-.011);
    outline.lineTo(z-gap,upper);
  }
  outline.lineTo(-.298,upper);outline.closePath();
  const geometry=new THREE.ExtrudeGeometry(outline,{depth:.032,bevelSize:.0008,bevelThickness:.001,bevelSegments:2})
    .translate(0,.691,-.016).rotateY(quarter);
  return {geometry,finish:'matteWhite'};
}
function endBent(exit:boolean):Piece[] {
  return [...leg(-.298),...leg(.298),
    exit ? slottedApron() : block(.034,.067,.596,[0,.691,0],'matteWhite'),
    block(.026,.049,.596,[0,.188,0],'matteWhite')];
}
const endX=[-.477,.160];
const ends=endX.map((x,i)=>part('B','end-frame-'+i,'带下横档端架','73 × 64 cm','frame',white,'panel-tall',
  [x,0,0],[i?.16:-.16,-.11,0],[-1.12+i*.82,.024,-.035],[0,0,-quarter],object(()=>endBent(i===1),true)));
step('摆放两端桌架','将端架宽围板贴住桌底，细横档朝外露出的脚端。抽撑出口留在折翼侧。','垂直提起端架，垫纸叠放。',ends,
  {kind:'wall-bracket',at:[.16,.692,.298],detail:'端架上肩与台底贴实'},{icon:'align',text:'两根下横档保持平行。'},{stagePose:inverted});
action(ends,'snap','对准两端桌架');
const center=(endX[0]+endX[1])/2;
const aprons=signs.map((z,i)=>part('C','apron-'+i,'长围板','60 × 6.7 cm','rail',white,'rail',
  [center,.691,z*.298],[0,-.13,z*.13],[-.73+i*.71,.013,.38],[quarter,0,0],object(()=>[
    block(.594,.067,.023,zero,'matteWhite'),...signs.map(s=>block(.026,.024,.015,[s*.299,0,0],'birch'))],true)));
const stretcher=part('D','stretcher','下层长横档','64 × 5 cm','rail',white,'rail',[center,.188,0],[0,-.11,.15],
  [.66,.014,.38],[quarter,0,0],object(()=>[block(.631,.047,.027,zero,'matteWhite')],true));
step('合上围板和下横档','上方两根围板分别接入桌脚，长横档居中接在两个端架的下横档之间。','扶住两端，先退出下横档，再分开围板。',[...aprons,stretcher],
  {kind:'dowel-tap',at:[.145,.188,0],detail:'长横档两头顶住端架横档'},{icon:'align',text:'两端同时对榫，避免单侧压弯。'},{stagePose:inverted});
action(aprons,'snap','嵌合上围板');action([stretcher],'snap','连接下层长横档');
const bolts=endX.flatMap((x,i)=>signs.map((z,j)=>part('E','top-bolt-'+i+j,'台底内六角螺栓','M6 × 78 mm','hardware','发黑钢','screw',
  [x,.656,z*.227],[0,-.10,z*.045],[-.91+(i*2+j)*.1,.007,1.16],[quarter,0,0],bolt(.078),{screwAxis:'y'})));
step('固定桌架','确认两端都贴紧桌面，再从围板底部对角拧入固定螺栓。','扶住端架，逐次松开四颗螺栓。',bolts,
  {kind:'cam-bolt',at:bolts[0].assembledPos,detail:'螺栓头贴住围板底面'},{icon:'align',text:'手动收紧，以免损伤木材。'},{usesAllenKey:true,stagePose:inverted});
action(bolts,'screw','收紧桌底四颗螺栓');

// Two guide channels retain a single pull-out carriage under the fixed top.
const guides=signs.map((z,i)=>part('F','channel-'+i,'侧撑导槽','42 cm','rail',white,'rail',[.001,.704,z*.178],
  [0,-.10,z*.08],[-.89+i*.49,.023,.63],zero,object(()=>[
    block(.422,.037,.010,[0,0,-.018],'matteWhite'),block(.422,.037,.010,[0,0,.018],'matteWhite'),
    block(.422,.005,.026,[0,-.016,0],'steel')],true)));
step('安装侧撑导槽','两条导槽平行安装在固定桌面底部，两端开口均与折翼方向一致。','托住导槽，分别从台底卸下。',guides,
  {kind:'wall-bracket',at:[.17,.697,.178],detail:'导槽中的滑道应平行'},{icon:'align',text:'保持两导槽间距一致，防止木撑卡住。'},{stagePose:inverted});
action(guides,'snap','装好平行导槽');
const leaves=part('G','drop-leaf','单翼折板','34 × 74 × 2.4 cm','panel',white,'panel-wide',[hingeX,.738,0],[.24,.1,0],
  [.16,.012,-.73],[Math.PI,0,0],object(()=>[block(.336,.024,.74,[.169,0,0],'matteWhite',.004)],true));
const hinges=signs.map((z,i)=>part('H','hinge-'+i,'折翼合页','56 × 32 mm','hardware','镀锌钢','wall-bracket',
  [hingeX,.724,z*.23],[0,-.08,z*.035],[.19+i*.10,.006,1.16],zero,object(()=>[
    block(.026,.002,.033,[-.014,0,0],'steel'),block(.026,.002,.033,[.014,0,0],'steel'),
    ...[-1,0,1].map(n=>({geometry:new THREE.CylinderGeometry(.003,.003,.01,16).rotateX(quarter).translate(0,-.002,n*.011),finish:'steel' as const}))])));
step('铰接活动桌翼','翻过桌架，托住折板。对正两侧合页，固定后让折板贴着端架外侧垂下。','托住折翼，松开合页再移开板件。',[leaves,...hinges],
  {kind:'wall-bracket',at:hinges[0].assembledPos,detail:'两只合页轴心共线'},{icon:'two-people',text:'翻桌时一人扶住端架，一人托住桌面。'},
  {partOverrides:Object.fromEntries(parts.map(p=>[p.id,{pos:p.assembledPos,rot:p===leaves?[0,0,-quarter] as Vec3:p.assembledRot}]))});
action([leaves],'snap','托住折翼对齐台边');action(hinges,'click-latch','接合两只合页');
const carriage=part('I','telescoping-brace','抽拉侧撑','49 × 40 cm','frame',white,'rail',[.235,.706,0],
  [.31,-.05,0],[.58,.026,.72],zero,object(()=>[
    ...signs.map(z=>block(.47,.025,.023,[0,0,z*.178],'matteWhite')),
    block(.032,.030,.382,[.220,0,0],'matteWhite'),
    ...signs.map(z=>block(.038,.007,.026,[.209,.016,z*.178],'rubber'))],true),{approachOffset:[-.28,0,0]});
step('抬起折翼并拉出侧撑','一手托平折翼，另一手沿导槽拉出侧撑，直到两个托垫抵住折翼下方。','托平折翼，推回侧撑后慢慢将折板放下。',[carriage],
  {kind:'shelf-pin',at:[.444,.724,.178],detail:'两个托垫在翼板下方承担支撑'},{icon:'align',text:'握侧撑前横杆，手指避开合页缝。'});
action([carriage],'slide-track','拉出木侧撑');
const stops=signs.map((z,i)=>part('J','stop-'+i,'侧撑止退销','Ø 6 × 16 mm','hardware','镀锌钢','shelf-pin',[.018,.704,z*.178],
  [0,-.09,z*.025],[.42+i*.07,.005,1.16],[0,0,quarter],object(()=>[
    {geometry:new THREE.CylinderGeometry(.003,.003,.016,16),finish:'steel'},
    {geometry:new THREE.CylinderGeometry(.005,.005,.003,16).translate(0,-.009,0),finish:'matteCharcoal'}])));
step('扣入侧撑止退销','将销扣入内端预留孔，试拉侧撑确认不会从导槽滑脱。','托住翼板，先退出两枚止退销。',stops,
  {kind:'shelf-pin',at:stops[0].assembledPos,detail:'止退销位于滑动木撑内端'},{icon:'align',text:'止退销入位后再在展开桌面上放东西。'});
action(stops,'click-latch','扣紧两枚止退销');
export const haugaFoldTableModel:FurnitureModelDefinition={
  meta:{id:'ikea-80585998',series:'HAUGA',cnName:'豪嘉 折叠桌',articleNumber:'805.859.98',category:'table',categoryLabel:'折叠餐桌',
    dimensions:'109 × 74 × 75 cm',subtitle:'白漆单翼桌 · 抽拉木侧撑',materialSummary:'暖白漆面木框、钢制导槽与合页',difficulty:'适中',estimatedMinutes:32,
    partCount:parts.filter(p=>p.category!=='hardware').length,hardwareCount:parts.filter(p=>p.category==='hardware').length,
    tagline:'抬起一侧翼板，沿台底拉出木撑，餐桌便多出一个座位。',swatchHex:'#f2eee4',floorRingRadius:.79,
    defaultCameraPos:camera,defaultCameraTarget:target,heroCameraPos:[1.22,.95,1.44],heroCameraTarget:target},
  parts,steps,buildTasks,buildParts,prepGuide:preparation('约 2.8 × 2.7 米，折翼一侧留空','2 人翻正餐桌',[.1,5.9,2.12],[0,0,.09],[
    {id:'allen',name:'内六角扳手',iconKind:'allen-key',required:true,workaround:'可使用同规格的手动内六角批头。'},
    {id:'mat',name:'地面软垫',iconKind:'panel-wide',required:false,workaround:'可摊平包装箱，并在漆面与纸板之间垫布。'}])};
