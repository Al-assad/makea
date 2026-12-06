import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createRoundedRectShape, createStudioMaterialPalette, createHexScrewGroup, finalizeBuiltPart, type StudioMaterialPalette, type StudioSurfaceKey } from '../three/materials';
import { createPanelGeometry, type Outline, type PanelBore } from './panelGeometry';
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
  const id = prefix + '-' + key;
  const spec: PartSpec = {
    id, name, enName: key.replace(/-/g, ' '), dimensions: dim, specDetail: dim,
    material, category, partCode: code, iconKind: icon,
    assembledPos: pos, assembledRot: zero, explodeOffset: offset,
    approachOffset: offset.map(n => n * .7) as Vec3,
    unpackPos: unpack, unpackRot: flat, stepIndex: steps.length,
    tip: '', disassembleTip: '', ...extra,
  };
  parts.push(spec);
  builders.set(id, make);
  return spec;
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

const prefix='hauga-set', paint='暖白漆面实木';
const camera:Vec3=[2.24,1.51,2.49], target:Vec3=[0,.355,0];
const inverted={pos:[0,.74,0] as Vec3,rot:[Math.PI,0,0] as Vec3};
function customize(mat:THREE.MeshStandardMaterial,finish:StudioSurfaceKey){
  if(finish==='matteWhite'){mat.color.setHex(0xf2eee3);mat.roughness=.53;}
}
// Four radiused corners and a smaller face outline create a continuous eased rim.
function roundedOutline(width:number,depth:number,radius:number):Outline {
  const corners=createRoundedRectShape(width,depth,radius).getPoints(8);
  return corners.filter((v,i)=>i===0 || v.distanceToSquared(corners[i-1])>1e-15)
    .filter((v,i)=>i===0 || v.distanceToSquared(corners[0])>1e-15)
    .map(v=>[v.x,v.y]);
}

function mortisedBoard(width:number,depth:number,thickness:number,radius:number,locations:number[][],through=false):Piece {
  const reach=through ? thickness : .012;
  const bores:PanelBore[]=locations.map(([x,z])=>({
    mouth:[x,-thickness/2,z],
    axis:'y',
    side:-1,
    profile:through ? [[0,.0034],[reach,.0034]] : [[0,.0034],[reach,.0034],[reach,0]],
  }));
  if (through) {
    for (const [x,z] of locations) bores.push({mouth:[x,thickness/2,z],axis:'y',side:1,profile:[[0,.0034]]});
  }
  const geometry=createPanelGeometry(
    roundedOutline(width,depth,radius),thickness,bores,
    {bevel:.001,faceOutline:roundedOutline(width-.002,depth-.002,radius-.001)},
  );
  return {geometry,finish:'matteWhite'};
}

const board=part('A','tabletop','圆边餐桌面','109 × 74 × 2.4 cm','panel',paint,'panel-wide',[0,.728,0],[0,.25,0],
  [-.62,.012,-.73],[Math.PI,0,0],object(()=>[mortisedBoard(1.09,.74,.024,.016,signs.flatMap(x=>signs.map(z=>[x*.479,z*.245])))],true));
step('倒放餐桌面','在铺开的纸箱上铺一层布，将圆边桌面正面朝下。','双手托住长边收起桌面。',[board],
  {kind:'wall-bracket',at:[-.47,.716,-.29],detail:'四角留给框架的平整承托面'},{icon:'protect',text:'清除纸板上的砂粒后再放桌面。'},{stagePose:inverted});
action([board],'snap','倒放桌面');

// A tapered square leg with a level foot and four softly eased edges.
function post(x:number,z:number,height:number):Piece[] {
  const width=.044,ankle=.031, transition=height*.59;
  const s=new THREE.Shape();
  s.moveTo(-ankle/2,0);s.lineTo(ankle/2,0);s.lineTo(width/2,transition);
  s.lineTo(width/2,height-.002);s.lineTo(-width/2,height-.002);s.lineTo(-width/2,transition);s.closePath();
  return [{geometry:new THREE.ExtrudeGeometry(s,{depth:width-.003,bevelSize:.001,bevelThickness:.0015,
    bevelSegments:2}).translate(x,.003,z-(width-.003)/2),finish:'matteWhite'},
    block(.031,.002,.035,[x,.001,z],'rubber',.001)];
}
function endFrame(seat:boolean):Piece[]{
  const h=seat?.427:.716,z=seat?.142:.303;
  const boreZ=seat?.095:.245;
  const rail=mortisedBoard(.033,2*z,.062,.003,signs.map(s=>[0,s*boreZ]),true);
  rail.geometry.translate(0,h-.032,0);
  return [...post(0,-z,h),...post(0,z,h),rail,
    block(.021,.043,2*z,[0,seat?.134:.211,0],'matteWhite')];
}
const ends=signs.map((s,i)=>part('B','table-end-'+i,'带横档桌端架','72 × 65 cm','frame',paint,'panel-tall',
  [s*.479,0,0],[s*.2,-.08,0],[.04+i*.79,.024,-.78],[0,0,-quarter],object(()=>endFrame(false),true)));
step('对齐两端桌架','让上围板紧贴台底，下横档朝两脚中间。两端架分别对正短边上的定位孔。','各扶一端，垂直提起端架。',ends,
  {kind:'wall-bracket',at:[-.479,.681,-.296],detail:'端架上肩贴住台底'},{icon:'align',text:'左右两端的下横档应等高。'},{stagePose:inverted});
action(ends,'snap','放稳两端桌架');
const aprons=signs.map((s,i)=>part('C','long-apron-'+i,'长边围板','92 × 6 cm','rail',paint,'rail',
  [0,.685,s*.303],[0,-.14,s*.18],[-.69,.012,-.20+i*.105],[quarter,0,0],
  object(()=>[block(.918,.062,.023,zero,'matteWhite'),
    ...signs.map(end=>block(.03,.024,.014,[end*.463,0,0],'birch'))],true)));
step('接合两根长围板','将围板端部的木榫对准桌脚内侧，两端交替轻推到位。','向外松开端架，退出长围板。',aprons,
  {kind:'dowel-tap',at:[-.461,.685,-.303],detail:'榫肩与腿面齐平'},{icon:'align',text:'先对正两端木榫，再将围板推平。'},{stagePose:inverted});
action(aprons,'snap','推入长围板');
const fixings=signs.flatMap((x,i)=>signs.map((z,j)=>part('D','table-bolt-'+i+j,'桌架内六角螺栓','M6 × 76 mm','hardware','发黑钢','screw',
  [x*.479,.716-.032-.062/2-.0018,z*.245],[0,-.10,0],[-1.10+(i*2+j)*.09,.007,1.22],[quarter,0,0],bolt(.076),{screwAxis:'y'})));
step('锁住桌架并翻正','将四颗固定螺栓穿过框架连接位，交替拧紧后共同翻正餐桌。','两人倒放餐桌，依次退出四颗固定螺栓。',fixings,
  {kind:'cam-bolt',at:fixings[0].assembledPos,detail:'扳手插到底后再收紧'},{icon:'two-people',text:'两人扶端架翻桌，避免让单腿承重。'},{stagePose:inverted,usesAllenKey:true});
action(fixings.slice(0,2),'screw','紧固左端');action(fixings.slice(2),'screw','紧固右端');

const seatsX=[-.79,.79];
const stoolEnds=seatsX.flatMap((x,i)=>signs.map((s,j)=>part('E','stool-end-'+i+j,'方凳端架','43 × 33 cm','frame',paint,'leg',
  [x+s*.137,0,0],[s*.08,-.04,(i?1:-1)*.13],[-1.12+(2*i+j)*.52,.023,.21],[0,0,-quarter],object(()=>endFrame(true),true))));
step('摆好两只方凳的端架','每只方凳使用两片端架。窄横档靠近地面，宽围板承托坐板。','两片端架相向收拢，垫纸叠放。',stoolEnds,
  {kind:'wall-bracket',at:[-.927,.399,-.142],detail:'上围板宽于脚边横档'},{icon:'align',text:'将两只方凳分别放在餐桌两侧，留出操作空间。'});
action(stoolEnds.slice(0,2),'snap','摆好左凳端架');action(stoolEnds.slice(2),'snap','摆好右凳端架');
const stoolRails=seatsX.flatMap((x,i)=>signs.map((s,j)=>part('F','stool-apron-'+i+j,'方凳侧围板','25 × 5 cm','rail',paint,'rail',
  [x,.398,s*.142],[0,.07,s*.11],[-.98+(i*2+j)*.36,.012,.50],[quarter,0,0],object(()=>[
    block(.244,.055,.023,zero,'matteWhite'),...signs.map(end=>block(.02,.022,.012,[end*.124,0,0],'birch'))],true))));
step('连接方凳侧围板','将两根短围板装进每只凳架上端的榫位，围出方形坐板支座。','略松两端架，抽出侧围板。',stoolRails,
  {kind:'dowel-tap',at:[-.917,.398,-.142],detail:'短围板的榫头完全入槽'},{icon:'align',text:'压实四个榫肩，再装坐板。'});
action(stoolRails,'snap','合拢两只方凳框架');
const seats=seatsX.map((x,i)=>part('G','square-seat-'+i,'圆角方坐板','36 × 36 × 2.2 cm','panel',paint,'panel-wide',
  [x,.438,0],[0,.18,0],[.55+i*.42,.011,.77],zero,object(()=>[mortisedBoard(.36,.36,.022,.014,signs.flatMap(x=>signs.map(z=>[x*.137,z*.095])))],true)));
step('放上两块方坐板','让坐板圆角朝上，四边伸出凳架的距离一致。','从对边同时抬起坐板。',seats,
  {kind:'shelf-pin',at:[-.927,.427,.142],detail:'四角须完全落在围板上'},{icon:'align',text:'先轻压对角，确认坐板平稳。'});
action(seats,'snap','对齐两块方坐板');
const seatBolts=seatsX.flatMap((x,i)=>signs.flatMap((s,j)=>signs.map((z,k)=>part('H','seat-bolt-'+i+j+k,'凳面固定螺栓','M6 × 74 mm','hardware','钢','screw',
  [x+s*.137,.362,z*.095],[0,-.09,0],[-.57+(i*4+j*2+k)*.095,.007,1.22],[quarter,0,0],bolt(.074),{screwAxis:'y'}))));
step('从凳底固定坐板','将凳面螺栓从上围板底面旋入坐板，再将两只凳子摆到桌侧。','托住坐板，退出凳底螺栓。',seatBolts,
  {kind:'cam-bolt',at:seatBolts[0].assembledPos,detail:'螺栓从下方收紧坐板'},{icon:'align',text:'紧固完成后再试坐。'},{usesAllenKey:true});
action(seatBolts,'screw','锁紧两只方凳的坐板');

export const haugaSetModel:FurnitureModelDefinition={
  meta:{id:'ikea-59575128',series:'HAUGA / HAUGA',cnName:'豪嘉 / 豪嘉 桌子和2个凳子',articleNumber:'595.751.28',category:'table',
    categoryLabel:'餐桌椅组合',dimensions:'109 × 74 × 74 cm',subtitle:'暖白木作 · 一桌两凳',materialSummary:'漆面木框、饰面板与钢制五金',
    difficulty:'适中',estimatedMinutes:38,partCount:parts.filter(p=>p.category!=='hardware').length,hardwareCount:parts.filter(p=>p.category==='hardware').length,
    tagline:'桌腿与凳腿的下横档彼此呼应，两只圆角方凳分列长桌两侧。',swatchHex:'#f2eee3',floorRingRadius:1.20,
    defaultCameraPos:camera,defaultCameraTarget:target,heroCameraPos:[1.67,1.21,2.08],heroCameraTarget:target},
  parts,steps,buildTasks,buildParts,prepGuide:preparation('约 3.0 × 2.8 米','2 人翻正餐桌',[.15,6.2,2.25],[.1,0,0],[
    {id:'allen',name:'内六角扳手',iconKind:'allen-key',required:true,workaround:'可用同规格手动内六角批头。'},
    {id:'pad',name:'软垫',iconKind:'panel-wide',required:false,workaround:'将包装箱摊平，在漆面下垫包装纸。'}])};
