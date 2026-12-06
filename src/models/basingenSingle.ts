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

const prefix='basingen-single',steel='炭灰粉末涂层钢';
const camera:Vec3=[1.04,.92,1.21],target:Vec3=[0,.425,0];
const inverted={pos:[0,.244,0] as Vec3,rot:[Math.PI,0,0] as Vec3};
function customize(mat:THREE.MeshStandardMaterial,finish:StudioSurfaceKey){
  if(finish==='matteCharcoal'){mat.color.setHex(0x414348);mat.roughness=.52;mat.metalness=.39;}
  if(finish==='rubber'){mat.color.setHex(0x36373a);mat.roughness=.9;}
}
function rounded(width:number,depth:number,r:number) {
  const s=new THREE.Shape(),x=width/2,y=depth/2;
  s.moveTo(-x+r,-y);s.lineTo(x-r,-y);s.quadraticCurveTo(x,-y,x,-y+r);
  s.lineTo(x,y-r);s.quadraticCurveTo(x,y,x-r,y);s.lineTo(-x+r,y);s.quadraticCurveTo(-x,y,-x,y-r);
  s.lineTo(-x,-y+r);s.quadraticCurveTo(-x,-y,-x+r,-y);s.closePath();return s;
}
const slotXs=[-.114,0,.114];
function plate(width:number,depth:number,thick:number,r:number,finish:StudioSurfaceKey):Piece{
  const s=rounded(width-.002,depth-.002,r);
  // Matching apertures in the rigid step and its mat keep the slots open.
  for(const x of slotXs){
    const outline=rounded(.046,.009,.004);
    const hole=new THREE.Path(outline.getPoints(7).reverse().map(p=>new THREE.Vector2(x+p.x,p.y)));
    s.holes.push(hole);
  }
  const geometry=new THREE.ExtrudeGeometry(s,{depth:thick-.002,bevelEnabled:true,bevelSize:.001,bevelThickness:.001,bevelSegments:2,curveSegments:12})
    .rotateX(-quarter).translate(0,-thick/2+.001,0);
  return {geometry,finish};
}
const stepPlate=part('A','step-shell','单阶踏板基座','44 × 34 cm','step','钢制踏板','panel-wide',[.014,.233,0],[0,.16,.045],
  [-.63,.015,-.64],[Math.PI,0,0],object(()=>[
    plate(.438,.338,.018,.029,'matteCharcoal'),
    ...signs.map(s=>block(.376,.024,.014,[0,-.018,s*.132],'matteCharcoal'))]));
step('倒放踏板基座','将踏板平面朝下放在软垫上，下方两道加强筋朝上。','将踏板与胶垫分开包好。',[stepPlate],
  {kind:'wall-bracket',at:[-.15,.218,.132],detail:'加强筋朝向腿架一侧'},{icon:'protect',text:'垫住板面，避免刮伤涂层。'},{stagePose:inverted});
action([stepPlate],'snap','放稳单阶踏板');
function tube(a:Vec3,b:Vec3,r:number):Piece {
  const start=new THREE.Vector3(...a),end=new THREE.Vector3(...b);
  const geometry=new THREE.CylinderGeometry(r,r,start.distanceTo(end),24);
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),end.clone().sub(start).normalize()));
  return {geometry:geometry.translate(...start.lerp(end,.5).toArray()),finish:'matteCharcoal'};
}
const outsideX=.220,insideX=.204,heel=.172,shoulder=.135;
function sideFrame(s:number):Piece[] {
  const pieces:Piece[]=[];
  for(const z of signs){
    pieces.push(tube([s*(outsideX-insideX),-.098,z*heel],[0,.098,z*shoulder],.0115),
      block(.039,.006,.043,[-s*.008,.101,z*shoulder],'matteCharcoal'));
  }
  pieces.push(tube([0,.093,-shoulder],[0,.093,shoulder],.010));
  return pieces;
}
const frames=signs.map((s,i)=>part('B','leg-frame-'+i,'外撇钢管脚架','35 × 21 cm','frame',steel,'leg',[s*insideX,.115,0],
  [s*.12,-.075,0],[-.98+i*.32,.029,-.11],[0,0,quarter],object(()=>sideFrame(s))));
step('对准左右脚架','两组脚架分别贴住踏板边缘。管腿张开的一端向外，接耳对准底部固定点。','先解除连接，再沿踏板宽度方向移开脚架。',frames,
  {kind:'wall-bracket',at:[-.196,.216,-.135],detail:'脚架接耳搭在加强筋下方'},{icon:'align',text:'两端朝外张开，四只脚掌才能均匀落地。'},{stagePose:inverted});
action(frames,'snap','定位两片脚架');
const cross=signs.map((z,i)=>part('C','cross-tie-'+i,'横向联结管','40 cm','rail',steel,'rail',[0,.183,z*.142],
  [0,-.09,z*.095],[-.62+i*.48,.009,.29],zero,object(()=>[
    tube([-.207,0,0],[.207,0,0],.009),...signs.map(x=>block(.017,.018,.019,[x*.197,0,0],'matteCharcoal'))])));
step('接合前后联结管','将两根联结管放入左右脚架之间，逐个对齐管端。','扶稳一片脚架后取下联结管。',cross,
  {kind:'shelf-pin',at:[-.204,.183,-.142],detail:'横向支撑靠紧两边脚架'},{icon:'align',text:'连接到位后检查脚架是否互相平行。'},{stagePose:inverted});
action(cross,'snap','接合前后两根横管');
const anchors=signs.flatMap((x,i)=>signs.map((z,j)=>part('D','deck-bolt-'+i+j,'踏板内六角螺栓','M6 × 16 mm','hardware','发黑钢','screw',
  [x*.197,.211,z*shoulder],[0,-.08,0],[-.95+(i*2+j)*.07,.006,.84],[0,0,quarter],bolt(.016),{screwAxis:'y'})));
step('锁紧踏板基座','将四颗螺栓从接耳下方带入，再按对角顺序紧固。','托住接耳，交替松开四角螺栓。',anchors,
  {kind:'cam-bolt',at:anchors[0].assembledPos,detail:'接耳不应与踏板之间留缝'},{icon:'align',text:'收紧前确认全部螺栓均已正确咬合。'},{stagePose:inverted,usesAllenKey:true});
action(anchors,'screw','交叉锁紧四角');
function shoe():Piece[] {
  const p=new THREE.LatheGeometry([[0,-.008],[.016,-.008],[.019,-.005],[.018,.005],[.014,.017],[.011,.018],[.011,.006],[0,.006]].map(([r,y])=>new THREE.Vector2(r,y)),32);
  return [{geometry:p,finish:'rubber'},
    ...[-.008,0,.008].map(z=>block(.020,.001,.003,[0,-.008,z],'rubber',.0005))];
}
const feet=signs.flatMap((x,i)=>signs.map((z,j)=>part('E','shoe-'+i+j,'宽底防滑脚套','Ø 38 mm','hardware','弹性橡胶','foot',
  [x*outsideX,.0085,z*heel],[x*.04,-.08,z*.04],[-.56+(i*2+j)*.07,.009,.84],zero,object(shoe))));
step('套入宽底脚套','按住脚套肩部推入管端，底部接触面朝外。装完后将踏板翻正。','倒置踏板，捏住脚套肩部旋转取下。',feet,
  {kind:'shelf-pin',at:feet[0].assembledPos,detail:'橡胶脚套包住管端并贴紧'},{icon:'align',text:'翻正后检查四脚是否同时接地。'},{stagePose:inverted});
action(feet,'click-latch','扣好四只防滑脚套');
const mat=part('F','traction-mat','纹理防滑踏面','42 × 32 cm','panel','炭灰弹性体','panel-wide',[.014,.244,0],[0,.18,.04],
  [.10,.005,-.62],zero,object(()=>{
    const pieces:Piece[]=[plate(.417,.315,.005,.023,'rubber')];
    for(const z of signs)for(let i=0;i<6;i++){
      const w=.367-i*.003;
      pieces.push(block(w,.0025,.006,[0,.0032,z*(.020+i*.024)],'rubber',.001));
    }
    return pieces;
  }));
step('压平防滑踏面','对齐三个排水槽，从中间向外压实嵌入式踏面，让边缘完全落入板面轮廓。','沿靠边位置缓慢揭起踏垫。',[mat],
  {kind:'shelf-pin',at:[.127,.247,0],detail:'踏垫与基座的排水槽上下相通'},{icon:'align',text:'四角翘起时请重新铺平，避免绊脚。'});
action([mat],'click-latch','压平带纹踏面');

const handleX=-.225;
// A continuous return bend has tangent straight sections and no sharp corners at the grip.
function returnHandle():Piece[] {
  const v=(z:number,y:number)=>new THREE.Vector3(0,y,z), path=new THREE.CurvePath<THREE.Vector3>();
  const z=.134,r=.056,top=.643,base=0;
  path.add(new THREE.LineCurve3(v(-z,base),v(-z,top-r)));
  path.add(new THREE.QuadraticBezierCurve3(v(-z,top-r),v(-z,top),v(-z+r,top)));
  path.add(new THREE.LineCurve3(v(-z+r,top),v(z-r,top)));
  path.add(new THREE.QuadraticBezierCurve3(v(z-r,top),v(z,top),v(z,top-r)));
  path.add(new THREE.LineCurve3(v(z,top-r),v(z,base)));
  return [{geometry:new THREE.TubeGeometry(path,92,.012,20,false),finish:'matteCharcoal'},
    {geometry:new THREE.CylinderGeometry(.015,.015,.151,28).rotateX(quarter).translate(0,top,0),finish:'rubber'}];
}
const collars=signs.map((s,i)=>part('G','mount-'+i,'侧扶手承插座','Ø 31 × 65 mm','hardware',steel,'shelf-pin',
  [handleX,.235,s*.134],[-.09,.04,s*.03],[.23+i*.12,.016,.84],[quarter,0,0],object(()=>[
    {geometry:new THREE.LatheGeometry([[.012,-.033],[.016,-.033],[.016,.033],[.012,.033],[.012,-.033]].map(([r,y])=>new THREE.Vector2(r,y)),32),finish:'matteCharcoal'},
    block(.035,.014,.024,[.016,-.018,0],'matteCharcoal')])));
step('对齐侧边承插座','两只承插座装在同侧脚架，开口朝上并保持同一直线。','拆下扶手后从侧架取下两个承插座。',collars,
  {kind:'wall-bracket',at:collars[0].assembledPos,detail:'套筒开口朝上，托臂接触脚架'},{icon:'align',text:'先将两个承插座对齐，再插入扶手。'});
action(collars,'snap','装好两个承插座');
const handle=part('H','u-handrail','U 形高扶手','高 66 × 宽 29 cm','frame',steel,'leg',[handleX,.242,0],[-.15,.20,0],
  [.63,.016,-.82],[0,0,-quarter],object(returnHandle));
step('插入 U 形扶手','握住两侧直管，使两端同时垂直落入套筒，直到横向锁孔对齐。','扶住两边立管，同时向上拔出。',[handle],
  {kind:'shelf-pin',at:[handleX,.255,-.134],detail:'两根立管插入套筒的深度一致'},{icon:'align',text:'在锁紧螺栓前，不要倚靠扶手。'});
action([handle],'snap','同时插入扶手两端');
const locks=signs.map((s,i)=>part('I','rail-bolt-'+i,'扶手锁紧螺栓','M6 × 30 mm','hardware','发黑钢','screw',
  [handleX-.018,.254,s*.134],[-.09,0,0],[.51+i*.09,.007,.84],[0,0,quarter],bolt(.030),{assembledRot:[0,0,-quarter],screwAxis:'x'}));
step('固定扶手并确认稳定','将锁紧螺栓从外侧穿过承插座和立管，交替旋紧。检查踏面平整与扶手连接。','扶住扶手，退出左右两颗锁紧螺栓。',locks,
  {kind:'cam-bolt',at:locks[0].assembledPos,detail:'锁紧螺栓穿过套筒与扶手立管'},{icon:'align',text:'使用前在平整地面确认凳脚、踏面和扶手均无松动。'},{usesAllenKey:true});
action(locks,'screw','紧固扶手锁栓');
export const basingenSingleModel:FurnitureModelDefinition={
  meta:{id:'ikea-00595755',series:'BÄSINGEN',cnName:'巴辛根 踏脚凳带扶手',articleNumber:'005.957.55',category:'stool',categoryLabel:'踏脚凳',
    dimensions:'48 × 39 × 90 cm',subtitle:'炭灰防滑踏面 · 单侧 U 形扶手',materialSummary:'烤漆钢管、橡胶脚套与弹性踏面',difficulty:'轻松',estimatedMinutes:22,
    partCount:parts.filter(p=>p.category!=='hardware').length,hardwareCount:parts.filter(p=>p.category==='hardware').length,
    tagline:'宽底踏面带排水槽与横向防滑纹，一侧的圆管向上弯成连续握把。',swatchHex:'#414348',floorRingRadius:.43,
    defaultCameraPos:camera,defaultCameraTarget:target,heroCameraPos:[.88,.78,1.03],heroCameraTarget:target},
  parts,steps,buildTasks,buildParts,prepGuide:preparation('约 2.5 × 2.1 米','1 人，插扶手时扶稳踏板', [.1,4.7,1.65],[.03,0,-.03],[
    {id:'allen',name:'内六角扳手',iconKind:'allen-key',required:true,workaround:'可用相同规格的手动内六角批头。'},
    {id:'mat',name:'防刮软垫',iconKind:'panel-wide',required:false,workaround:'可使用平整纸箱或干净布料作衬垫。'}])};
