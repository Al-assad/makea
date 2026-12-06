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

const prefix='sandsberg-marius',steel='黑色粉末涂层钢';
const camera:Vec3=[1.92,1.38,2.28],target:Vec3=[0,.34,0];
const inverted={pos:[0,.74,0] as Vec3,rot:[Math.PI,0,0] as Vec3};
function customize(mat:THREE.MeshStandardMaterial,finish:StudioSurfaceKey){
  if(finish==='matteCharcoal'){mat.color.setHex(0x302e30);mat.roughness=.43;mat.metalness=.43;}
  if(finish==='plasticLight'){mat.color.setHex(0x39383a);mat.roughness=.50;}
  if(finish==='blackBrown')mat.color.setHex(0x413c39);
}
const top=part('A','square-top','方桌面','67 × 67 × 1.8 cm','panel','深色饰面板','panel-wide',[0,.731,0],[0,.21,0],
  [-.68,.009,-.68],[Math.PI,0,0],object(()=>[block(.67,.018,.67,zero,'blackBrown',.003)],true));
step('面朝下放置方桌面','将饰面朝下放在原包装上，四角预留的框架空间朝上。','用两手托住方桌面对边。',[top],
  {kind:'wall-bracket',at:[-.28,.722,-.28],detail:'方桌面底侧的支承区'},{icon:'protect',text:'先取走纸箱上的金属件，避免划伤饰面。'},{stagePose:inverted});
action([top],'snap','放稳方桌面');
const apron=part('B','rim','焊接钢围框','62 × 62 × 3 cm','frame',steel,'rail',[0,.707,0],[0,-.13,0],
  [.12,.046,-.68],zero,object(()=>{
    const tubes:Piece[]=[];
    for(const s of signs){
      tubes.push(block(.62,.03,.019,[0,0,s*.3005],'matteCharcoal'),block(.019,.03,.582,[s*.3005,0,0],'matteCharcoal'));
      for(const z of signs)tubes.push(
        block(.019,.047,.019,[s*.292,-.022,z*.292],'matteCharcoal'),
        block(.043,.004,.024,[s*.2695,.013,z*.20],'matteCharcoal')
      );
    }
    return tubes;
  }));
step('对准方形钢围框','四个管套朝上，将围框贴在桌面底侧。桌沿四边露出的宽度应一致。','垂直取下围框。',[apron],
  {kind:'wall-bracket',at:[-.292,.688,-.292],detail:'腿管套在围框的角接头外侧'},{icon:'align',text:'四角齐平后再装钢腿。'},{stagePose:inverted});
action([apron],'snap','对准钢围框');
const topBolts=signs.flatMap((x,i)=>signs.map((z,j)=>part('I','top-bolt-'+i+j,'桌面连接螺钉','M5 × 14 mm','hardware','发黑钢','screw',
  [x*.276,.716,z*.20],[0,-.08,0],[.66+(i*2+j)*.07,.006,1.03],[quarter,0,0],bolt(.014),{screwAxis:'y'})));
step('紧固桌面与钢框','穿过四个接耳的螺钉贴紧后，确认钢框无法相对桌面滑动。','扶住围框，退出四个桌面连接螺钉。',topBolts,
  {kind:'cam-bolt',at:topBolts[0].assembledPos,detail:'螺钉头抵住接耳底面'},{icon:'align',text:'手动收紧，避免饰面板内的连接孔滑牙。'},{stagePose:inverted,usesAllenKey:true});
action(topBolts,'screw','紧固桌面与围框');
function squareTube():Piece[]{
  const s=new THREE.Shape(),h=.013, k=.0105, hole=new THREE.Path();
  s.moveTo(-h,-h);s.lineTo(h,-h);s.lineTo(h,h);s.lineTo(-h,h);s.closePath();
  hole.moveTo(-k,-k);hole.lineTo(-k,k);hole.lineTo(k,k);hole.lineTo(k,-k);hole.closePath();s.holes.push(hole);
  return [{geometry:new THREE.ExtrudeGeometry(s,{depth:.682,bevelEnabled:false}).rotateX(-quarter).translate(0,-.341,0),finish:'matteCharcoal'}];
}
const legs=signs.flatMap((x,i)=>signs.map((z,j)=>part('C','table-leg-'+i+j,'方钢桌腿','68 × 2.6 cm','leg',steel,'leg',
  [x*.292,.348,z*.292],[x*.14,-.10,z*.14],[-.98+(i*2+j)*.08,.013,.07],[quarter,0,0],object(squareTube))));
step('插入四根方管腿','角管套进入腿管开口，沿同一方向插到底。','扶稳围框，分别抽出腿管。',legs,
  {kind:'shelf-pin',at:[-.292,.682,-.292],detail:'管口罩住钢制角接头'},{icon:'align',text:'不要以扭转腿管的方式强行对孔。'},{stagePose:inverted});
action(legs.slice(0,2),'snap','插入左侧桌腿');action(legs.slice(2),'snap','插入右侧桌腿');
const bolts=signs.flatMap((x,i)=>signs.map((z,j)=>part('D','leg-bolt-'+i+j,'接头内六角螺栓','M6 × 28 mm','hardware','发黑钢','screw',
  [x*.306,.679,z*.292],[x*.11,0,0],[-.94+(i*2+j)*.07,.006,1.03],[0,0,quarter],bolt(.028),
  {assembledRot:[0,0,x*quarter],screwAxis:'x'})));
step('锁紧钢腿接头','先让四颗螺栓咬合螺纹，再逐角用扳手收紧。','逐角松开螺栓，同时扶住方管。',bolts,
  {kind:'cam-bolt',at:bolts[0].assembledPos,detail:'螺栓头紧贴管壁即可停手'},{icon:'align',text:'如遇阻力，先退出并重新对孔。'},{stagePose:inverted,usesAllenKey:true});
action(bolts,'screw','锁紧四个腿接头');
const feet=legs.map((leg,i)=>part('E','square-plug-'+i,'方管脚塞','26 × 26 mm','hardware','弹性塑料','foot',
  [leg.assembledPos[0],.004,leg.assembledPos[2]],[0,-.08,0],[-.49+i*.08,.004,1.03],zero,
  object(()=>[block(.027,.008,.027,zero,'rubber'),block(.020,.015,.020,[0,.011,0],'rubber')])));
step('压入脚塞并翻正','用掌根将四个脚塞压进方管，确认均贴合后扶框翻正餐桌。','倒放钢框，沿脚塞边缘退出。',feet,
  {kind:'shelf-pin',at:feet[0].assembledPos,detail:'管口全部被橡胶底边包住'},{icon:'protect',text:'翻转时握住钢框，不要抓住单根桌腿。'},{stagePose:inverted});
action(feet,'click-latch','压实四个脚塞');

const stoolX=[-.618,.618];
// One continuous bent tube per bow, with a central saddle in the second bow.
function bow(lift:number):Piece[] {
  const v=(x:number,y:number)=>new THREE.Vector3(x,y,0);
  const path=new THREE.CurvePath<THREE.Vector3>();let p=v(-.176,.011);
  const line=(q:THREE.Vector3)=>{path.add(new THREE.LineCurve3(p,q));p=q;};
  const bend=(c:THREE.Vector3,q:THREE.Vector3)=>{path.add(new THREE.QuadraticBezierCurve3(p,c,q));p=q;};
  line(v(-.119,.414));bend(v(-.115,.435),v(-.094,.435));line(v(-.046,.435));
  bend(v(-.026,.435),v(-.018,.435-lift));line(v(.018,.435-lift));bend(v(.027,.435),v(.046,.435));
  line(v(.094,.435));bend(v(.115,.435),v(.119,.414));line(v(.176,.011));
  const components:Piece[]=[{geometry:new THREE.TubeGeometry(path,72,.007,14,false),finish:'matteCharcoal'}];
  for(const s of signs){
    components.push({geometry:new THREE.CylinderGeometry(.008,.010,.013,20).translate(s*.176,.0065,0),finish:'rubber'},
      block(.025,.005,.033,[s*.083,.440,0],'matteCharcoal'));
  }
  return components;
}
const bows=stoolX.flatMap((x,i)=>signs.map((s,j)=>part('F','bow-'+i+j,'弯管凳架','35 × 44 cm','frame',steel,'leg',[x,0,0],
  [s*.09,-.06,(i?1:-1)*.11],[-.52+(i*2+j)*.42,.0165,-.20],[quarter,0,0],
  object(()=>bow(j*.016)),{assembledRot:[0,s*quarter/2,0]})));
step('交叉两组弯管凳架','每凳使用两片弯管。两片互转直角，使中央弯槽避开另一根管子。','先提起带弯槽的一片，再分开凳架。',bows,
  {kind:'wall-bracket',at:[stoolX[0],.427,0],detail:'弯槽从另一片管架下方交错'},{icon:'align',text:'四个脚垫全部落地后再装凳面。'});
action(bows.slice(0,2),'snap','展开左侧交叉凳架');action(bows.slice(2),'snap','展开右侧交叉凳架');

function perforatedSeat():Piece[]{
  const disk=new THREE.Shape(); disk.absarc(0,0,.16,0,Math.PI*2,false);
  // Five finger openings are through-cuts; the underside collar stiffens the perimeter.
  for(let k=0;k<5;k++){
    const angle=Math.PI*2*k/5,hole=new THREE.Path();
    hole.absarc(.063*Math.cos(angle),.063*Math.sin(angle),.014,0,Math.PI*2,true);disk.holes.push(hole);
  }
  const face=new THREE.ExtrudeGeometry(disk,{depth:.004,bevelSize:.0014,bevelThickness:.0014,bevelSegments:3,curveSegments:32})
    .rotateX(-quarter).translate(0,-.002,0);
  const lip=new THREE.LatheGeometry([[.156,-.009],[.160,-.008],[.161,-.003],[.160,0],[.157,0],[.156,-.009]].map(([r,y])=>new THREE.Vector2(r,y)),80);
  return [{geometry:face,finish:'plasticLight'},{geometry:lip,finish:'plasticLight'}];
}
const seats=stoolX.map((x,i)=>part('G','round-seat-'+i,'五孔圆凳面','Ø 32 cm','panel','黑色模压聚丙烯','round-table',[x,.446,0],
  [0,.16,0],[.09+i*.40,.01,.63],zero,object(perforatedSeat)));
step('对正五孔圆凳面','圆面翻边朝下，将底侧定位点对准交叉弯管的四个接耳。','双手提起凳面，避免拉扯孔缘。',seats,
  {kind:'shelf-pin',at:[stoolX[0]+.059,.441,.059],detail:'接耳位于凳面成型定位点下'},{icon:'align',text:'五个圆孔保持畅通，凳架贴实座面。'});
action(seats,'snap','放上两块五孔凳面');
const seatBolts=stoolX.flatMap((x,i)=>signs.flatMap((dx,j)=>signs.map((dz,k)=>part('H','seat-bolt-'+i+j+k,'凳面固定螺钉','M5 × 10 mm','hardware','发黑钢','screw',
  [x+dx*.059,.437,dz*.059],[dx*.02,-.075,dz*.02],[.04+(i*4+j*2+k)*.068,.006,1.03],[0,0,quarter],bolt(.010),{screwAxis:'y'}))));
step('固定两块圆面','从座面下方依次锁住四个接耳，检查两只凳子的四脚是否都落地。','退出接耳处螺钉后托住圆面。',seatBolts,
  {kind:'cam-bolt',at:seatBolts[0].assembledPos,detail:'螺钉仅需贴紧钢接耳'},{icon:'align',text:'使用手动扳手，避免损伤塑料凳面。'},{usesAllenKey:true});
action(seatBolts.slice(0,4),'screw','固定左凳圆面');action(seatBolts.slice(4),'screw','固定右凳圆面');

export const sandsbergMariusSetModel:FurnitureModelDefinition={
  meta:{id:'ikea-89629224',series:'SANDSBERG / MARIUS',cnName:'桑德贝利 / 玛留斯 桌子和2个凳子',articleNumber:'896.292.24',category:'table',
    categoryLabel:'餐桌椅组合',dimensions:'67 × 67 × 74 cm',subtitle:'方管钢桌 · 双五孔圆凳',materialSummary:'烤漆钢、深色板材与模压塑料',
    difficulty:'轻松',estimatedMinutes:28,partCount:parts.filter(p=>p.category!=='hardware').length,hardwareCount:parts.filter(p=>p.category==='hardware').length,
    tagline:'小方桌配两只轻巧的玛留斯圆凳，五个通孔与交叉弯管勾出凳子的轮廓。',swatchHex:'#373638',floorRingRadius:1.02,
    defaultCameraPos:camera,defaultCameraTarget:target,heroCameraPos:[1.47,1.15,1.89],heroCameraTarget:target},
  parts,steps,buildTasks,buildParts,prepGuide:preparation('约 2.5 × 2.6 米','1 人，翻桌时可请同伴扶住对边',[.2,5.5,2.04],[0,0,.01],[
    {id:'allen',name:'内六角扳手',iconKind:'allen-key',required:true,workaround:'可换用同规格手动内六角批头。'},
    {id:'pad',name:'防刮衬垫',iconKind:'panel-wide',required:false,workaround:'可将外箱摊平，纸板接缝避开桌面角部。'}])};
