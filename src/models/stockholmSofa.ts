import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createHexScrewGroup, createStudioMaterialPalette, finalizeBuiltPart, type StudioMaterialPalette } from '../three/materials';
import type { BuildInteractionKind, BuildTask, BuiltPartObject, FurnitureModelDefinition as FurnitureAssembly, PartSpec, StepSpec, Vec3 } from '../types/furniture';

const zero:Vec3=[0,0,0], signs=[-1,1] as const, q=Math.PI/2;
type Finish='cloth'|'welt'|'lining'|'walnut'|'birch'|'metal'|'steel'|'rubber';
type Shape={geo:T.BufferGeometry; finish:Finish; pos?:Vec3};
type Draw=(palette:StudioMaterialPalette,id:string)=>BuiltPartObject;
type Focus=NonNullable<StepSpec['loupe']>;
function box(w:number,h:number,d:number,pos:Vec3,finish:Finish,round=.003):Shape {
  return {geo:new RoundedBoxGeometry(w,h,d,3,Math.min(round,w/3,h/3,d/3)),pos,finish};
}
function rod(a:Vec3,b:Vec3,r:number,finish:Finish,rTop=r):Shape {
  const start=new T.Vector3(...a),end=new T.Vector3(...b);
  const geo=new T.CylinderGeometry(rTop,r,start.distanceTo(end),20);
  geo.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),end.clone().sub(start).normalize()));
  return {geo,finish,pos:start.lerp(end,.5).toArray() as Vec3};
}
function tube(points:T.Vector3[],r:number,finish:Finish,closed=false):Shape {
  return {geo:new T.TubeGeometry(new T.CatmullRomCurve3(points,closed),Math.max(24,points.length*2),r,8,closed),finish};
}
function shape(make:()=>Shape[]):Draw {
  return (p,id)=>{
    const group=new T.Group(),meshes:T.Mesh[]=[],edges:T.LineSegments[]=[];
    for(const {geo,finish,pos=zero} of make()){
      const mat=finish==='cloth'||finish==='welt'||finish==='lining' ? textile(finish) : p[finish].clone();
      const mesh=new T.Mesh(geo,mat);
      mesh.position.set(...pos);mesh.castShadow=mesh.receiveShadow=true;
      const edge=new T.LineSegments(new T.EdgesGeometry(geo,55),p.edge.clone());edge.position.copy(mesh.position);
      group.add(mesh,edge);meshes.push(mesh);edges.push(edge);
    }
    return finalizeBuiltPart(id,{group,meshes,edges},false);
  };
}
const bolt=(length:number):Draw=>(p,id)=>finalizeBuiltPart(id,createHexScrewGroup(length,p.matteCharcoal,p.socket,p.edge),false);

const prefix='stockholm-sofa', velvet='桑德巴卡深绿丝绒';
const camera:Vec3=[2.35,1.30,2.90],target:Vec3=[0,.405,0];
const unpackCamera:Vec3=[.20,8.65,2.87],unpackTarget:Vec3=[0,0,.18],space='约 4.4 × 3.6 米';
function textile(finish:'cloth'|'welt'|'lining'){
  return new T.MeshPhysicalMaterial({color:finish==='lining'?0x403e39:finish==='welt'?0x30483b:0x2f4a3e,
    roughness:finish==='lining'?.96:.83,sheen:finish==='lining'?0:1,sheenRoughness:.63,sheenColor:0x71927b});
}
const pow=(x:number,e:number)=>Math.sign(x)*Math.pow(Math.abs(x),e);
// Superellipsoids keep the cushion crown soft without a flat box face.
function cushion(w:number,h:number,d:number):Shape[]{
  const geo=new T.SphereGeometry(1,64,32),v=geo.attributes.position;
  for(let i=0;i<v.count;i++)v.setXYZ(i,pow(v.getX(i),.42)*w/2,pow(v.getY(i),.54)*h/2,pow(v.getZ(i),.42)*d/2);
  geo.computeVertexNormals();
  const pieces:Shape[]=[{geo,finish:'cloth'}];
  for(const sign of signs){
    const latitude=sign*.49, scaler=Math.pow(Math.sqrt(1-latitude*latitude),.42);
    const points=Array.from({length:80},(_,i)=>{const t=i*Math.PI/40;return new T.Vector3(
      pow(Math.cos(t),.42)*w/2*scaler,pow(latitude,.54)*h/2,pow(Math.sin(t),.42)*d/2*scaler);});
    pieces.push(tube(points,.0018,'welt',true));
  }
  pieces.push(box(w*.46,.006,.003,[0,0,-d*.499],'lining'),box(.022,.007,.003,[w*.21,.003,-d*.503],'metal'));
  return pieces;
}
// Loft one varying-height band around the curved back corners and both arms.
function upholsteredShell():Shape[]{
  const curve=new T.CurvePath<T.Vector3>(),v=(x:number,z:number)=>new T.Vector3(x,0,z);
  let p=v(-.977,.4382);
  const line=(to:T.Vector3)=>{curve.add(new T.LineCurve3(p,to));p=to;};
  const corner=(via:T.Vector3,to:T.Vector3)=>{curve.add(new T.QuadraticBezierCurve3(p,via,to));p=to;};
  line(v(-.977,-.182));corner(v(-.977,-.362),v(-.787,-.362));line(v(.787,-.362));
  corner(v(.977,-.362),v(.977,-.182));line(v(.977,.4382));
  const pos:number[]=[],idx:number[]=[], welt:T.Vector3[]=[], rows=172,radial=40;
  for(let i=0;i<=rows;i++){
    const t=i/rows,c=curve.getPointAt(t),heading=curve.getTangentAt(t);
    const end=Math.min(t,1-t)*curve.getLength(),cap=Math.sqrt(1-Math.pow(1-Math.min(end/.083,1),2));
    const top=.635+.162*T.MathUtils.smoothstep(-c.z,-.09,.34),low=.245;
    const mid=(low+top)/2,half=(top-low)/2,side=new T.Vector3(-heading.z,0,heading.x);
    for(let j=0;j<radial;j++){
      const a=j*Math.PI*2/radial, across=.078*pow(Math.cos(a),.68)*cap;
      pos.push(c.x+side.x*across,mid+half*pow(Math.sin(a),.54)*cap,c.z+side.z*across);
      if(i<rows){const k=i*radial+j,l=i*radial+(j+1)%radial;idx.push(k,k+radial,l,l,k+radial,l+radial);}
    }
    welt.push(new T.Vector3(c.x,mid+half*cap,c.z));
  }
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setIndex(idx);geo.computeVertexNormals();
  return [{geo,finish:'cloth'},tube(welt,.0018,'welt')];
}
export function buildStockholmSofa():FurnitureAssembly {

  const parts:PartSpec[]=[], steps:StepSpec[]=[], buildTasks:BuildTask[]=[];
  const makers=new Map<string,Draw>();
  function add(code:string,key:string,name:string,dim:string,category:PartSpec['category'],material:string,icon:string,
    pos:Vec3,explode:Vec3,unpack:Vec3,flat:Vec3,make:Draw,opts:Partial<PartSpec>={}){
    const id=prefix+'-'+key;
    const p:PartSpec={id,name,enName:key.replace(/-/g,' '),partCode:code,dimensions:dim,specDetail:dim,category,material,iconKind:icon,
      assembledPos:pos,assembledRot:zero,explodeOffset:explode,approachOffset:explode.map(x=>x*.68) as Vec3,
      unpackPos:unpack,unpackRot:flat,stepIndex:steps.length,tip:'',disassembleTip:'',...opts};
    parts.push(p);makers.set(id,make);return p;
  }
  function stage(title:string,desc:string,reverse:string,ps:PartSpec[],interaction:BuildInteractionKind,focus:Focus,
    caution:NonNullable<StepSpec['caution']>,extra:Partial<StepSpec>={}){
    const index=steps.length, codes=[...new Set(ps.map(p=>p.partCode!))],groups=codes.map(c=>ps.filter(p=>p.partCode===c));
    for(const p of ps){p.stepIndex=index;p.tip=desc;p.disassembleTip=reverse;}
    const items=groups.map(g=>({code:g[0].partCode,name:g[0].name,spec:g[0].dimensions,iconKind:g[0].iconKind!,qty:String(g.length),highlightPartIds:g.map(p=>p.id)}));
    const hw=ps.filter(p=>p.category==='hardware'), primary=ps[0];
    steps.push({index,title,description:desc,tip:desc,disassembleTitle:reverse,disassembleDescription:reverse,disassembleTip:reverse,
      partIds:ps.map(p=>p.id),stagePose:{pos:zero,rot:zero},needItems:items,
      callouts:groups.map(g=>({id:g[0].id,text:g[0].partCode+' × '+g.length,pos:g[0].assembledPos,partIds:g.map(p=>p.id)})),
      hardwareSummary:items.map(n=>n.name+' × '+n.qty).join(' · '),hardwareBadge:{iconKind:(hw[0]??primary).iconKind!,count:hw.length||ps.length,label:(hw[0]??primary).name},
      usesAllenKey:interaction==='screw',loupe:focus,caution,cameraPos:camera,cameraTarget:target,...extra});
    buildTasks.push({id:primary.id+'-task',label:title,sublabel:desc,partIds:ps.map(p=>p.id),primaryPartId:primary.id,guideStepIndex:index,
      interaction,needsAlignment:interaction==='snap'});
  }
  const inspect=(anchorPos:Vec3,caption:string,kind:Focus['kind']='wall-bracket'):Focus=>({kind,anchorPos,caption});
  const note=(text:string,icon:NonNullable<StepSpec['caution']>['icon']='align')=>({text,icon});

  const upside={pos:[0,.303,0] as Vec3,rot:[Math.PI,0,0] as Vec3};
  const chassis=add('A','chassis','软包座框','197 × 83 cm','frame','实木、弹簧与丝绒','panel-wide',[0,.236,0],[0,-.10,0],
    [-.94,.067,-1.06],zero,shape(()=>{
      const m:Shape[]=[];
      for(const z of signs)m.push(box(1.966,.122,.053,[0,0,z*.387],'cloth',.022));
      for(const x of signs)m.push(box(.046,.118,.758,[x*.956,0,0],'birch'),
        ...signs.map(z=>box(.111,.025,.094,[x*.884,-.05,z*.321],'walnut')));
      for(let i=0;i<16;i++){
        const x=-.864+i*.1152;
        const pts=Array.from({length:49},(_,j)=>new T.Vector3(x+.0155*Math.sin(j*Math.PI/3),.038+.008*Math.sin(j*Math.PI/48),-.369+j*.738/48));
        m.push(tube(pts,.0024,'steel'),...signs.map(z=>box(.021,.009,.018,[x,.040,z*.369],'metal')));
      }
      return m;
    }));
  stage('倒放实木座框','将座框倒扣在软垫上，找到四个胡桃木腿的连接位。','从对边托起座框。',[chassis],'snap',
    inspect([-.884,.181,-.321],'底角加厚木块承接腿部螺杆'),note('搬放时两人扶木框，避开弹簧。','two-people'),{stagePose:upside});
  const legs=signs.flatMap((x,i)=>signs.map((z,j)=>add('B','walnut-leg-'+i+j,'斜锥胡桃木腿','高 17.6 cm','leg','胡桃木与毛毡','leg',
    [x*.887,.086,z*.326],[x*.14,-.09,z*.095],[-1.03+(i*2+j)*.26,x<0?.051:.030,1.47],[0,0,q],shape(()=>[
      rod([x*.033,-.083,z*.024],[0,.088,0],.017,'walnut',.027),rod([x*.033,-.086,z*.024],[x*.033,-.082,z*.024],.016,'rubber'),
      rod([0,.086,0],[0,.090,0],.029,'metal'),rod([0,.087,0],[0,.112,0],.004,'steel')] ),
    {screwAxis:'y'})));
  for(const [i,pair] of [legs.slice(0,2),legs.slice(2)].entries())stage('旋入'+(i?'右':'左')+'侧斜腿','将金属螺杆旋入角座，使锥腿足端向外张开。','倒放座框后以手退下腿件。',pair,'screw',
    inspect(pair[0].assembledPos,'腿肩紧贴座框底角','cam-bolt'),note('用手旋紧，保护胡桃木漆面。'),{stagePose:upside});
  const sling=add('C','spring-deck','弹簧隔离承托布','181 × 73 cm','panel','织带与衬布','panel-wide',[0,.288,.015],[0,.12,0],
    [.98,.009,-1.07],zero,shape(()=>[box(1.807,.012,.731,zero,'lining',.006),
      ...Array.from({length:7},(_,i)=>box(.035,.002,.736,[-.78+i*.26,-.007,0],'lining'))]));
  stage('铺上弹簧承托布','两人翻正底架，将承托布沿内框铺平并扣住布边。','从前边开始揭起承托布。',[sling],'click-latch',
    inspect([-.78,.281,.31],'织带朝下，覆盖蛇形弹簧'),note('将布边拉平，避免卷入坐垫。'));
  const shell=add('D','wrap-shell','一体弧形靠背扶手','211 × 80 cm','frame',velvet,'back-panel',zero,[0,.22,-.18],
    [0,-.24,.015],zero,shape(upholsteredShell));
  stage('落下一体弧形围背','两人托住围背两端，将背部和两侧的连接位置同时落在木框上。','松开连接螺栓，两端同时抬起围背。',[shell],'snap',
    inspect([-.97,.293,.24],'扶手与背部连续，开口朝前'),note('抓住围背底边，避免单独拉拽扶手。','two-people'));
  const fasteners=signs.flatMap((x,i)=>[-.278,-.07,.245].map((z,j)=>add('E','shell-bolt-'+i+j,'围背内六角螺栓','M6 × 40 mm','hardware','发黑钢','screw',
    [x*.930,.271,z],[x*-.11,0,.1],[.17+(i*3+j)*.083,.008,1.47],[0,0,q],bolt(.040),{screwAxis:'x',assembledRot:[0,0,-x*q]})));
  stage('紧固围背连接点','从座内侧交替旋入六颗螺栓，扶手前端与前围板对齐后收紧。','托住围背，分两轮松开六个连接点。',fasteners,'screw',
    inspect(fasteners[0].assembledPos,'螺杆沿横向穿入扶手底座','cam-bolt'),note('各处先带入数圈，再交替收紧。'));
  const centers=[-.60,0,.60];
  const seats=centers.map((x,i)=>add('F','seat-'+i,'双滚边座垫','60 × 69 × 15 cm','panel',velvet,'panel-wide',
    [x,.369,.085],[x*.17,.22,.16],[-.84+i*.83,.078,.94],zero,shape(()=>cushion(.601,.151,.686))));
  for(const [i,seat] of seats.entries())stage('放入'+['左','中','右'][i]+'座垫','拉链朝后，将座垫压平在承托布上。','托起座垫前缘，再从围背中取出。',[seat],'snap',
    inspect([seat.assembledPos[0],.39,.397],'前侧双滚边同高'),note('坐垫四周留出自然回弹空间。'));
  const backs=centers.map((x,i)=>add('G','back-cushion-'+i,'松软靠垫','60 × 38 × 17 cm','panel',velvet,'back-panel',[x,.596,-.209],
    [x*.17,.20,-.09],[-.84+i*.83,.089,1.94],zero,shape(()=>cushion(.597,.170,.384)),{assembledRot:[-q-.16,0,0]}));
  stage('整理三只靠垫','把拉链放在下方，将三只靠垫略向后倾，沿围背拍匀。','由上缘向前托起靠垫。',backs,'snap',
    inspect([0,.60,-.244],'靠垫背面沿软壳轻靠'),note('保持三只靠垫接缝与座位对齐。'));
  const rounds=signs.map((s,i)=>add('H','bolster-'+i,'圆形筒抱枕','Ø 16 × 31 cm','panel',velvet,'panel',
    [s*.803,.508,.073],[s*.13,.27,.15],[1.47,.081,-.25+i*.46],zero,shape(()=>{
      const m:Shape[]=[{geo:new T.CylinderGeometry(.079,.079,.293,64).rotateX(q),finish:'cloth'}];
      for(const z of signs)m.push({geo:new T.SphereGeometry(1,40,20).scale(.079,.079,.013).translate(0,0,z*.146),finish:'cloth'},
        {geo:new T.TorusGeometry(.078,.0018,8,64).translate(0,0,z*.146),finish:'welt'},
        {geo:new T.SphereGeometry(.008,16,10).scale(1,1,.38).translate(0,0,z*.159),finish:'welt'});
      return m;
    })));
  stage('摆放两只圆筒抱枕','把抱枕顺着扶手放在两端座垫上，圆形滚边朝前。','直接抱起两只筒枕。',rounds,'snap',
    inspect([-.803,.508,.231],'筒枕端面有同色包扣与细滚边'),note('抱枕落在坐垫上即可。'));
  const meta={id:prefix,series:'STOCKHOLM',cnName:'斯德哥尔摩 三人沙发',articleNumber:'802.450.56',dimensions:'211 × 88 × 80 cm',
    subtitle:'桑德巴卡深绿丝绒 · 斜锥胡桃木腿',materialSummary:'丝绒、弹簧座框与胡桃木',estimatedMinutes:35,swatchHex:'#2F4A3E',
    tagline:'深绿丝绒从扶手绕过后背，胡桃木高腿托起低矮、柔软的三人座。'};

  const checklist=[...new Set(parts.map(p=>p.partCode!))].sort().map(code=>{
    const ps=parts.filter(p=>p.partCode===code),first=ps[0];return {id:code,code,name:first.name,spec:first.dimensions,
      qty:ps.length,iconKind:first.iconKind!,partIds:ps.map(p=>p.id),isHardware:first.category==='hardware'};
  });
  return {meta:{...meta,category:'sofa',categoryLabel:'沙发',difficulty:'适中',defaultCameraPos:camera,defaultCameraTarget:target,
    heroCameraPos:[2.02,1.18,2.42],heroCameraTarget:target,floorRingRadius:1.39,
    partCount:parts.filter(p=>p.category!=='hardware').length,hardwareCount:parts.filter(p=>p.category==='hardware').length},
    parts,steps,buildTasks,prepGuide:{checklist,people:'2 人配合搬放',floorSpace:space,
      tools:[{id:'key',name:'内六角扳手',iconKind:'allen-key',required:true,workaround:'可使用同规格手动内六角批头。'},
        {id:'blanket',name:'清洁软垫',iconKind:'panel-wide',required:false,workaround:'可在摊开的包装箱上铺干净床单。'}],
      unpackCameraPos:unpackCamera,unpackCameraTarget:unpackTarget,unpackCallouts:checklist.map(g=>({id:g.code,text:g.code,
        pos:parts.find(p=>p.id===g.partIds[0])!.unpackPos!,partIds:g.partIds}))},
    buildParts(){const palette=createStudioMaterialPalette();return new Map(parts.map(p=>[p.id,makers.get(p.id)!(palette,p.id)]));}};
}
