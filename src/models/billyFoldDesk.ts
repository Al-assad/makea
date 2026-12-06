import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createStudioMaterialPalette, createHexScrewGroup, finalizeBuiltPart, type StudioMaterialPalette, type StudioSurfaceKey } from '../three/materials';
import { createPanelGeometry, rectangularOutline, type PanelBore } from './panelGeometry';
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

const prefix='billy-fold', white='白色饰面板';
const camera:Vec3=[1.51,1.18,1.98],target:Vec3=[0,.49,.21];
const faceUp={pos:[0,.167,.53] as Vec3,rot:[-quarter,0,0] as Vec3};
function customize(mat:THREE.MeshStandardMaterial,finish:StudioSurfaceKey){
  if(finish==='matteWhite'){mat.color.setHex(0xf4f0e9);mat.roughness=.53;}
}
function panel(width:number,height:number,depth:number):Factory{
  return object(()=>[block(width,height,depth,zero,'matteWhite',.0014)],true);
}
// Blind holes are machined on the inner face only. The untouched outer face stays smooth.
function drilledSide(sign:number):Factory {
  return object(()=>{
    const bores:PanelBore[]=[];
    for(let i=0;i<27;i++){
      const localY=-.432+i*.032;
      for(const z of [-.105,.105]){
        bores.push({mouth:[-sign*.009,localY,z],axis:'x',side:sign<0?1:-1,
          profile:[[0,.0026],[.008,.0026],[.009,0]]});
      }
    }
    const geometry=createPanelGeometry(rectangularOutline(1.06,.33),.018,bores,
      {rotation:new THREE.Euler(0,0,quarter)});
    return [{geometry,finish:'matteWhite'}];
  },true);
}
const sides=signs.map((s,i)=>part('A','side-'+i,'高侧板','106 × 33 × 1.8 cm','panel',white,'panel-tall',
  [s*.391,.53,0],[s*.22,0,0],[-.66+i*1.15,.009,-.86],[0,0,quarter],drilledSide(s)));
step('仰放两块侧板','将背板槽朝内，两块侧板用包装纸板垫齐。','从柜体两侧取下侧板，饰面之间垫纸。',sides,
  {kind:'back-nail',at:[-.382,.20,-.155],detail:'背板槽靠近侧板后缘'},{icon:'protect',text:'避免用板材的薄边支撑整柜。'},{stagePose:faceUp});
action(sides,'snap','摆好两块侧板');
const boards=[['base',.070],['mid',.724],['top',1.051]].map(([key,y],i)=>part('B',String(key),'固定横板','76.4 × 31.6 cm','panel',white,'panel-wide',
  [0,Number(y),.002],[0,(i-1)*.14,.13],[-.74+i*.81,.009,-.47],zero,panel(.764,.018,.316)));
const plinth=part('C','plinth','前踢脚板','76 × 6 cm','rail',white,'plinth',[0,.031,.137],[0,-.05,.14],
  [.94,.009,-.16],[quarter,0,0],panel(.764,.062,.016));
step('合拢柜体骨架','将底板、中层板和顶板端头对准侧板，矮踢脚板立在底板前沿下方。','托住各横板，先松开踢脚板，再分离骨架。',[...boards,plinth],
  {kind:'cam-bolt',at:[-.38,.724,.11],detail:'固定中层板为桌根提供支点'},{icon:'align',text:'横板前缘应与左右侧板齐平。'},{stagePose:faceUp});
action([boards[0],plinth],'snap','连接底板和踢脚板');action(boards.slice(1),'snap','放入中层板和顶板');
const cabinetBolts=signs.flatMap((s,i)=>boards.map((b,j)=>part('L','case-bolt-'+i+j,'柜体连接螺栓','M6 × 42 mm','hardware','镀锌钢','screw',
  [s*.401,b.assembledPos[1],-.065],[s*.11,0,0],[-.85+(i*3+j)*.09,.007,1.79],[0,0,quarter],
  (id,p)=>finalizeBuiltPart(id,createHexScrewGroup(.042,p.metal,p.socket,p.edge,.0055),false),
  {assembledRot:[0,0,s*quarter],screwAxis:'x'})));
step('紧固固定横板','螺栓从侧板外侧穿入三块横板端部。先全部带入，再左右交替收紧。','扶住固定横板，交替退出左右螺栓。',cabinetBolts,
  {kind:'cam-bolt',at:cabinetBolts[0].assembledPos,detail:'螺杆应对准横板中线'},{icon:'align',text:'锁紧前再次确认柜体对角线一致。'},{stagePose:faceUp,usesAllenKey:true});
action(cabinetBolts,'screw','固定三块横板');
const back=part('D','back','薄背板','77 × 100 cm','panel','白色纤维板','back-panel',[0,.555,-.157],[0,.02,-.21],
  [-.77,.003,.26],[quarter,0,0],panel(.772,.985,.004));
step('沿槽推入背板','从顶端沿两侧背槽平推薄背板，让下边落在底板后槽。','托住背板，沿槽将它抽出。',[back],
  {kind:'back-nail',at:[-.382,1.02,-.157],detail:'薄板边缘应完整进入槽口'},{icon:'align',text:'若背板弓起，先检查柜体两条对角线。'},{stagePose:faceUp});
back.approachOffset=[0,.42,0];action([back],'slide-track','沿槽推入背板');
const anchors=signs.map((s,i)=>part('E','angle-'+i,'防倾倒角码','30 × 30 mm','hardware','镀锌钢','wall-bracket',[s*.30,1.038,-.146],
  [0,.10,-.10],[.64+i*.09,.017,.13],zero,object(()=>[
    block(.029,.003,.031,zero,'steel'),block(.029,.028,.003,[0,.012,-.014],'steel')])));
step('扶正并定位角码','两人将柜体扶正靠墙，把角码贴在顶板后侧，按墙体材质选用匹配固定件锁牢。','先收起桌面，扶住柜体，再释放墙面连接。',anchors,
  {kind:'wall-bracket',at:anchors[0].assembledPos,detail:'直角的两面分别贴住柜体和墙面'},{icon:'wall',text:'柜体固定到墙上后再拉出写字桌。'});
action(anchors,'snap','定位两处防倾倒角码');
const shelves=[.385,.895].map((y,i)=>part('F','shelf-'+i,'活动搁板','76 × 28 cm','panel',white,'panel-wide',[0,y,-.014],[0,.09,.19],
  [.12+i*.81,.016,.47],zero,object(()=>[block(.762,.018,.283,zero,'matteWhite'),
    ...signs.flatMap(s=>signs.map(z=>block(.012,.006,.012,[s*.377,-.012,z*.105],'metal')))],true)));
step('落下两层搁板','每块搁板的四角对正搁板托，再水平放下。','先清空书本，再水平抬出活动搁板。',shelves,
  {kind:'shelf-pin',at:[-.377,.373,-.119],detail:'搁板底面平稳压住托钉'},{icon:'align',text:'逐角轻压检查，搁板不应翘起。'});
action(shelves,'snap','安放上下搁板');
const rails=signs.map((s,i)=>part('G','guide-'+i,'桌面伸缩导轨','32 cm','rail','镀锌钢','rail',
  [s*.348,.711,.141],[s*.11,-.06,.12],[-.15+i*.42,.008,.80],zero,object(()=>[
    block(.015,.004,.312,zero,'steel'),block(.004,.016,.312,[s*.007,.006,0],'steel'),
    block(.012,.007,.29,[0,.006,.14],'metal')])));
step('安装两侧抽拉导轨','让两轨开口朝前、同高平行，连接到固定中层板下方。','收回内轨，再从两侧卸下轨道。',rails,
  {kind:'wall-bracket',at:rails[0].assembledPos,detail:'活动内轨沿柜体前后方向伸缩'},{icon:'align',text:'先检查轨距，再装活动桌架。'});
action(rails,'snap','对齐抽拉轨道');
const apron=part('H','caster-frame','窄边移动桌架','73 × 66 cm','frame',white,'panel-tall',[0,.386,.608],[0,0,.25],
  [-.79,.019,1.22],[quarter,0,0],object(()=>[
    ...signs.map(s=>block(.037,.682,.038,[s*.342,0,0],'matteWhite')),
    block(.69,.065,.031,[0,.308,0],'matteWhite'),
    block(.69,.045,.028,[0,-.235,0],'matteWhite')],true));
const foldedZ=.183;
const storedFrame={pos:[0,.386,foldedZ] as Vec3,rot:zero};
function workingPoses(){return Object.fromEntries(parts.map(p=>[p.id,{pos:p.assembledPos,rot:p.assembledRot}]));}
step('对正前置移动桌架','先将窄边桌架放在书柜前沿，横档朝内，轮座孔向下。','托住桌面并从前方取出桌架。',[apron],
  {kind:'wall-bracket',at:[0,.694,foldedZ],detail:'桌架上横档对接折叠桌面'},{icon:'align',text:'装轮前扶稳桌架。'},
  {partOverrides:{...workingPoses(),[apron.id]:storedFrame},callouts:[{id:'frame',text:'H',pos:storedFrame.pos,partIds:[apron.id]}]});
action([apron],'snap','定位移动桌架');
function caster():Piece[]{
  const wheel=new THREE.CylinderGeometry(.021,.021,.013,32).rotateZ(quarter).translate(0,.021,.006);
  const axle=new THREE.CylinderGeometry(.005,.005,.025,16).rotateZ(quarter).translate(0,.021,.006);
  const swivel=new THREE.CylinderGeometry(.012,.012,.004,24).translate(0,.041,0);
  return [{geometry:wheel,finish:'rubber'},{geometry:axle,finish:'steel'},{geometry:swivel,finish:'metal'},block(.029,.005,.03,[0,.044,0],'steel'),
    ...signs.map(s=>block(.003,.023,.014,[s*.009,.030,.005],'steel'))];
}
const wheels=signs.map((s,i)=>part('I','caster-'+i,'万向脚轮','Ø 42 mm','hardware','钢支架与橡胶轮','foot',[s*.342,0,.608],
  [s*.05,-.09,.06],[.62+i*.09,0,.9],zero,object(caster)));
const storedWheels=Object.fromEntries(wheels.map(p=>[p.id,{pos:[p.assembledPos[0],0,foldedZ] as Vec3,rot:zero}]));
step('压入左右万向轮','将轮座插入前桌架底端，两只轮胎应同时接地。','支起桌架，分别拔出两只脚轮。',wheels,
  {kind:'shelf-pin',at:[-.342,.045,foldedZ],detail:'轮座端面贴合立腿'},{icon:'align',text:'试转两只脚轮，确认转向支架不碰木腿。'},
  {partOverrides:{...workingPoses(),[apron.id]:storedFrame,...storedWheels},callouts:[{id:'casters',text:'I × 2',pos:[-.342,.021,foldedZ],partIds:ids(wheels)}]});
action(wheels,'click-latch','扣入两只脚轮');
const leaves=[.274,.506].map((z,i)=>part('J','desk-leaf-'+i,'折叠写字面板','73 × 23 cm','panel',white,'panel-wide',
  [0,.737,z],[0,.12,.19+i*.13],[.13+i*.79,.011,1.37],zero,object(()=>[
    block(.733,.020,.231,zero,'matteWhite',.003),
    ...signs.map(s=>({geometry:new THREE.CylinderGeometry(.003,.003,.038,16).rotateZ(quarter).translate(s*.253,-.008,i?-.116:.116),finish:'steel' as const}))],true)));
// In the parked position both leaves occupy one footprint just inside the cabinet front.
const storedRoot=[0,.737,.035] as Vec3;
const closed=workingPoses();
delete closed[leaves[1].id];
closed[apron.id]=storedFrame;
Object.assign(closed,storedWheels);
closed[leaves[0].id]={pos:storedRoot,rot:zero};
step('将内板接入导轨','将内板从前方送进导轨。合页边朝外，桌架保留在柜前。','支住内板，沿轨道向前抽出。',[leaves[0]],
  {kind:'wall-bracket',at:[-.348,.716,.14],detail:'内板底部的滑座与两条轨道对正'},
  {icon:'align',text:'两侧滑座一起入轨后再推进。'},{partOverrides:closed,
    callouts:[{id:'root',text:'J',pos:storedRoot,partIds:[leaves[0].id]}]});
leaves[0].approachOffset=[0,0,.22];action([leaves[0]],'slide-track','内板滑入柜前导轨');
leaves[1].stepIndex=steps.length;
const storedOuter:Vec3=[0,.759,.035];
step('叠放并连接外折板','外板折回内板上方，保持合页三段轴套同轴，再接合外板。','托住外板并释放合页连接。',[leaves[1]],
  {kind:'wall-bracket',at:[-.253,.747,.151],detail:'收起时两块板上下叠放'},
  {icon:'align',text:'握在板件外缘，不要从夹缝托举。'},
  {partOverrides:{...closed,[leaves[1].id]:{pos:storedOuter,rot:[Math.PI,0,0]}},
   callouts:[{id:'fold',text:'J',pos:storedOuter,partIds:[leaves[1].id]}]});
action([leaves[1]],'snap','接合柜前折板');
const locks=signs.map((s,i)=>part('K','leaf-lock-'+i,'桌面限位扣','32 mm','hardware','镀锌钢','wall-bracket',[s*.31,.719,.614],
  [0,-.08,.035],[.65+i*.08,.008,.22],zero,object(()=>[block(.017,.005,.033,zero,'steel'),block(.014,.009,.012,[0,-.005,.009],'matteCharcoal')])));
step('拉出桌架、展平并锁住桌面','将脚轮架向前拉出，内板随滑轨伸出。沿合页翻平外板，扣紧前横档下方的限位件。','托住写字面，解开两侧限位件。',locks,
  {kind:'wall-bracket',at:locks[0].assembledPos,detail:'止动舌扣在前横档内侧'},{icon:'align',text:'两侧均锁住后再使用桌面。'});
action(locks,'click-latch','锁住展开的写字桌面');
export const billyFoldDeskModel:FurnitureModelDefinition={
  meta:{id:'ikea-80579761',series:'BILLY',cnName:'毕利 书柜，带可折叠桌',articleNumber:'805.797.61',category:'shelf',categoryLabel:'书柜',
    dimensions:'80 × 33 × 106 cm',subtitle:'白色矮书柜 · 脚轮折叠写字桌',materialSummary:'白色饰面板、钢制铰链与脚轮',
    difficulty:'进阶',estimatedMinutes:48,partCount:parts.filter(p=>p.category!=='hardware').length,hardwareCount:parts.filter(p=>p.category==='hardware').length,
    tagline:'从层板前拉出带脚轮的桌架，双折面板展开成为写字台。',swatchHex:'#eeeae3',floorRingRadius:1.00,
    defaultCameraPos:camera,defaultCameraTarget:target,heroCameraPos:[1.22,1.05,1.75],heroCameraTarget:target},
  parts,steps,buildTasks,buildParts,prepGuide:preparation('约 3.1 × 3.3 米，柜前预留拉桌空间','2 人扶正并固定柜体',[.15,6.9,2.40],[0,0,.32],[
    {id:'driver',name:'手动螺丝刀',iconKind:'screwdriver',required:true,workaround:'可使用适配螺头的手柄与批头。'},
    {id:'pad',name:'软垫',iconKind:'panel-wide',required:false,workaround:'摊开外箱并垫包装纸保护饰面。'}])};
