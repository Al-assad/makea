import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createHexScrewGroup, createStudioMaterialPalette, finalizeBuiltPart, type StudioMaterialPalette } from '../three/materials';
import type { BuildInteractionKind, BuildTask, BuiltPartObject, FurnitureModelDefinition as FurnitureAssembly, PartPose, PartSpec, StepSpec, Vec3 } from '../types/furniture';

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
      if(finish==='cloth') projectWeave(geo);
      const mesh=new T.Mesh(geo,mat);
      mesh.position.set(...pos);mesh.castShadow=mesh.receiveShadow=true;
      const edge=new T.LineSegments(new T.EdgesGeometry(geo,55),p.edge.clone());edge.position.copy(mesh.position);
      group.add(mesh,edge);meshes.push(mesh);edges.push(edge);
    }
    return finalizeBuiltPart(id,{group,meshes,edges},false);
  };
}
const bolt=(length:number):Draw=>(p,id)=>finalizeBuiltPart(id,createHexScrewGroup(length,p.matteCharcoal,p.socket,p.edge),false);

const prefix='jattebo',cloth='黄绿色宽纹灯芯绒';
const camera:Vec3=[2.26,1.36,2.84],target:Vec3=[0,.36,0];
const unpackCamera:Vec3=[.22,8.5,2.82],unpackTarget:Vec3=[0,0,.20],space='约 4.1 × 4.0 米';
let ribMap:T.DataTexture|undefined;
function ribbing(){
  if(ribMap)return ribMap;
  const n=64,data=new Uint8Array(n*n*4);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const theta=x/n*Math.PI*2+.026*Math.sin(y/n*Math.PI*4),k=4*(y*n+x);
    const ridge=Math.pow((1+Math.cos(theta))/2,.40),nap=Math.sin(y*Math.PI/2+x*.33);
    data[k]=data[k+1]=data[k+2]=Math.round(36+ridge*200+nap*5);data[k+3]=255;
  }
  ribMap=new T.DataTexture(data,n,n,T.RGBAFormat);
  ribMap.wrapS=ribMap.wrapT=T.RepeatWrapping;ribMap.magFilter=T.LinearFilter;ribMap.minFilter=T.LinearMipmapLinearFilter;
  ribMap.generateMipmaps=true;ribMap.needsUpdate=true;return ribMap;
}
// Keep wale pitch in metres and orient the cords down the sides and along the seat.
function projectWeave(geo:T.BufferGeometry){
  const p=geo.attributes.position,n=geo.attributes.normal,uv=new Float32Array(2*p.count);
  for(let i=0;i<p.count;i++){
    const side=Math.abs(n.getX(i))>.70, horizontal=Math.abs(n.getY(i))>.70;
    uv[2*i]=(side?p.getZ(i):p.getX(i))/.0095;
    uv[2*i+1]=(horizontal?p.getZ(i):p.getY(i))/.020;
  }
  geo.setAttribute('uv',new T.BufferAttribute(uv,2));
}
function textile(finish:'cloth'|'welt'|'lining'){
  return new T.MeshPhysicalMaterial({color:finish==='cloth'?0x87814a:finish==='welt'?0x787442:0x514d42,
    roughness:.91,sheen:.58,sheenColor:0xa6a16a,sheenRoughness:.78,
    ...(finish==='cloth'?{bumpMap:ribbing(),bumpScale:.0018}:{})});
}
function piping(w:number,d:number,y:number,r:number):Shape{
  const path:T.Vector3[]=[];
  for(let c=0;c<4;c++)for(let j=0;j<=8;j++){
    const angle=(c+j/8)*q,x=(c===0||c===3?1:-1)*(w/2-r),z=(c<2?1:-1)*(d/2-r);
    path.push(new T.Vector3(x+r*Math.cos(angle),y,z+r*Math.sin(angle)));
  }
  return tube(path,.0014,'welt',true);
}
export function buildJattebo():FurnitureAssembly {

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

  const widths=[.702,1.038], centers=[-.519,.351], front=.470,rear=-.270, depth=front-rear, mid=(front+rear)/2;
  const boxes=widths.map((w,i)=>add('A','storage-'+i,i?'一座半储物座箱':'单座储物座箱',Math.round(w*100)+' × 74 cm','frame','木框、织物衬里与灯芯绒','drawer-unit',
    [centers[i],.167,mid],[(i?1:-1)*.28,-.08,.12],[-.84+i*1.30,.167,-1.04],zero,shape(()=>{
      const m:Shape[]=[box(w-.042,.014,depth-.046,[0,-.123,0],'lining'),
        box(w,.252,.027,[0,0,depth/2-.0135],'cloth',.010),box(w,.252,.024,[0,0,-depth/2+.012],'lining',.007)];
      for(const s of signs){
        m.push(box(.025,.252,depth-.051,[s*(w/2-.0125),0,0],'cloth',.009),
          box(.016,.015,depth-.048,[s*(w/2-.034),-.11,0],'birch'),
          box(w-.05,.024,.013,[0,.113,s*(depth/2-.026)],'birch'));
        for(const z of signs)m.push(box(.046,.041,.046,[s*(w/2-.067),-.1465,z*(depth/2-.065)],'rubber',.006),
          box(.028,.005,.025,[s*(w/2-.028),.127,z*.286],'rubber'));
      }
      return m;
    })));
  stage('摆放单座储物箱','将窄座箱放到左侧，底脚落地，开口朝上。','扶住木框抬起窄座箱。',[boxes[0]],'snap',
    inspect([-.519,.044,mid],'箱底缩进，四只底脚支承座箱'),note('从箱框底部抬，不要拉扯面料。','two-people'));
  stage('与一座半座箱并排','较宽座箱放在右侧，使两箱的前沿和顶缘对齐。','两人托住宽座箱移开。',[boxes[1]],'snap',
    inspect([-.168,.289,.40],'两座箱相邻长边对齐'),note('对缝时避开两箱之间的夹点。'));
  const joins=[-.14,.36].map((z,i)=>add('B','module-clip-'+i,'跨箱连接扣','66 × 35 mm','hardware','镀锌钢','wall-bracket',
    [-.168,.278,z],[0,.12,.06],[.52+i*.12,.030,1.67],zero,shape(()=>[
      box(.060,.003,.033,zero,'steel'),...signs.flatMap(x=>[
        box(.003,.031,.032,[x*.028,-.014,0],'steel'),rod([x*.020,-.013,0],[x*.029,-.013,0],.005,'metal')])])));
  stage('扣住座箱连接件','将两枚跨箱扣落在内侧箱壁的接口上，确认前后端都已扣牢。','解开跨箱扣，再分离座箱。',joins,'click-latch',
    inspect(joins[1].assembledPos,'两侧扣舌同时包住接耳'),note('两箱接合面应贴紧。'));
  const hingeY=.305,hingeZ=-.237,openAngle=-.97;
  const brackets=widths.flatMap((w,i)=>signs.map((s,j)=>add('C','hinge-'+i+j,'座盖阻尼铰链座','65 × 52 mm','hardware','镀锌钢','wall-bracket',
    [centers[i]+s*(w/2-.065),hingeY,hingeZ],[s*.04,.13,-.13],[-.97+(2*i+j)*.115,.045,1.70],zero,shape(()=>[
      box(.032,.041,.004,[0,-.023,-.012],'steel'),box(.032,.004,.049,[0,-.041,.01],'metal'),
      ...signs.map(x=>rod([x*.016-.005,0,0],[x*.016+.005,0,0],.008,'steel')),
      rod([-.024,0,0],[.024,0,0],.0037,'metal')] ))));
  stage('装入四个后铰链座','每个座箱后沿装一对轴座，开口朝前，转轴保持水平。','支住座盖后再卸下轴座。',brackets,'snap',
    inspect(brackets[0].assembledPos,'同一座箱上的两根轴必须共线'),note('先装好铰链和阻尼杆，再放座盖。'));
  const screws=brackets.flatMap((b,i)=>signs.map((s,j)=>add('D','hinge-bolt-'+i+j,'轴座固定螺栓','M6 × 20 mm','hardware','发黑钢','screw',
    [b.assembledPos[0]+s*.009,.279,hingeZ-.009],[0,.045,.095],[-.36+(i*2+j)*.079,.009,1.70],[0,0,q],bolt(.020),
    {assembledRot:[-q,0,0],screwAxis:'z'})));
  stage('锁紧轴座螺栓','从座箱内部将每个轴座上的两颗螺栓交替收紧。','托住铰链，逐对退下轴座螺栓。',screws,'screw',
    inspect(screws[0].assembledPos,'螺帽贴住铰链底板','cam-bolt'),note('确认轴座不晃动后再连接支撑杆。'));
  const rotating=(z:number,y:number,angle:number):Vec3=>[0,hingeY+y*Math.cos(angle)-z*Math.sin(angle),hingeZ+y*Math.sin(angle)+z*Math.cos(angle)];
  const lids=widths.map((w,i)=>add('E','padded-lid-'+i,i?'一座半软包座盖':'单座软包座盖',Math.round(w*100)+' × 74 cm','panel',cloth,'panel-wide',
    [centers[i],hingeY,hingeZ],[centers[i]*.16,.30,.18],[-.86+i*1.33,.018,.02],zero,shape(()=>{
      const z=mid-hingeZ;
      const m:Shape[]=[box(w-.003,.135,depth,[0,.070,z],'cloth',.029),
        box(w-.038,.015,depth-.046,[0,-.005,z],'birch',.006),
        box(w-.062,.002,depth-.071,[0,-.013,z],'lining'),
        ...signs.map(x=>box(.029,.009,.080,[x*(w/2-.065),-.003,.025],'metal'))];
      const seam=piping(w-.027,depth-.027,.125,.027);seam.geo.translate(0,0,z);m.push(seam);
      for(let k=0;k<8;k++)m.push(box(.019,.004,depth*.85,[(k-3.5)*w/9,-.015,z],'lining'));
      return m;
    }),{approachOffset:[0,.16,.03]}));
  const allPoses=()=>Object.fromEntries(parts.map(p=>[p.id,{pos:p.assembledPos,rot:p.assembledRot}])) as Record<string,PartPose>;
  function lifted(visible:PartSpec[]) {
    const poses=allPoses();
    for(const p of lids)if(visible.includes(p))poses[p.id]={pos:p.assembledPos,rot:[openAngle,0,0]};else delete poses[p.id];
    return poses;
  }
  for(const [i,lid] of lids.entries())stage('挂入'+(i?'宽':'窄')+'座盖','两人托住座盖前缘，在抬起的位置对正两侧铰链轴。','一人托住座盖，另一人解除转轴连接。',[lid],'snap',
    inspect(lid.assembledPos,'座盖后缘绕轴座旋转'),note('阻尼支撑尚未连接，必须有人扶住座盖。','two-people'),
    {partOverrides:lifted(lids.slice(0,i+1))});
  const cylinders:PartSpec[]=[], pistons:PartSpec[]=[], opened:Record<string,PartPose>={};
  for(const [i,w] of widths.entries())for(const [j,side] of signs.entries()){
    const x=centers[i]+side*(w/2-.055),base:Vec3=[x,.155,-.174];
    const end=(angle:number):Vec3=>{const v=rotating(.203,-.012,angle);return [x,v[1],v[2]];};
    const tilt=(at:Vec3):Vec3=>[Math.atan2(at[2]-base[2],at[1]-base[1]),0,0];
    const cyl=add('F','damper-'+i+j,'阻尼支撑筒','长 162 mm','hardware','涂层钢','shelf-pin',base,[side*.07,.1,.04],
      [-.97+(2*i+j)*.23,.014,2.04],[0,0,q],shape(()=>[rod(zero,[0,.162,0],.008,'rubber'),rod([0,.155,0],[0,.163,0],.009,'steel'),
        rod([-.012,0,0],[.012,0,0],.009,'metal')]),{assembledRot:tilt(end(0))});
    const piston=add('G','piston-'+i+j,'伸缩活塞杆','长 177 mm','hardware','抛光钢','shelf-pin',end(0),[side*.07,.15,.03],
      [.05+(2*i+j)*.23,.014,2.04],[0,0,q],shape(()=>[rod([0,-.177,0],zero,.0037,'metal'),
        rod([-.012,0,0],[.012,0,0],.008,'steel')]),{assembledRot:tilt(end(0))});
    cylinders.push(cyl);pistons.push(piston);opened[cyl.id]={pos:base,rot:tilt(end(openAngle))};opened[piston.id]={pos:end(openAngle),rot:tilt(end(openAngle))};
  }
  const mountPoses=lifted(lids);Object.assign(mountPoses,opened);pistons.forEach(p=>delete mountPoses[p.id]);
  stage('扣住阻尼筒下端','保持座盖打开，将两边支撑筒的下耳套到座箱托点。','先撑住座盖，再释放下耳。',cylinders,'click-latch',
    inspect(cylinders[0].assembledPos,'筒身随座盖抬起绕下托点转动','shelf-pin'),note('继续托住座盖。','two-people'),{partOverrides:mountPoses});
  stage('接合伸缩活塞杆','将活塞杆插入支撑筒，球头扣到座盖底面对应的支座。','移除杆端前先托稳座盖。',pistons,'click-latch',
    inspect(opened[pistons[0].id].pos,'活塞杆与阻尼筒保持同一轴线','shelf-pin'),note('手不要伸入铰链和阻尼杆的运动路径。'),{partOverrides:{...lifted(lids),...opened},callouts:[{id:'raised-pistons',text:'G × 4',pos:opened[pistons[0].id].pos,partIds:pistons.map(p=>p.id)}]});
  const backs=widths.map((w,i)=>add('H','padded-back-'+i,'独立软包靠背',Math.round(w*100)+' × 20 × 67 cm','panel',cloth,'back-panel',
    [centers[i],.375,-.373],[centers[i]*.16,.14,-.24],[-.86+i*1.30,.112,1.18],[q,0,0],shape(()=>[
      box(w-.003,.67,.202,zero,'cloth',.030),...signs.map(s=>box(.031,.087,.018,[s*(w/2-.095),-.166,.102],'steel'))])));
  stage('缓降座盖，挂好两块靠背','确认支撑杆双端入位，双手引导座盖缓慢降下，再沿座箱后侧挂入靠背。','托住靠背，上提脱离挂点。',backs,'slide-track',
    inspect([centers[0],.37,-.274],'靠背下半部贴合箱体后壁'),note('降盖前确认箱口和盖板之间没有手指。'));
  const arms=signs.map((s,i)=>add('I','block-arm-'+i,'独立块状扶手','18 × 95 × 67 cm','panel',cloth,'panel-tall',[s*.96,.375,0],
    [s*.23,.07,0],[1.48,.092,-.82+i*1.10],[0,0,q],shape(()=>[
      box(.18,.67,.95,zero,'cloth',.024),...signs.flatMap(z=>[box(.010,.063,.044,[-s*.087,-.13,z*.283],'metal'),
        box(.053,.04,.055,[0,-.355,z*.351],'rubber')])])));
  for(const [i,a] of arms.entries())stage('挂入'+(i?'右':'左')+'侧扶手','将扶手内侧挂片对准座箱，垂直下压至外沿齐平。','沿挂片方向抬离扶手。',[a],'click-latch',
    inspect([a.assembledPos[0],.24,.28],'两处挂片均承接在座箱侧壁'),note('确认扶手贴合后再移动沙发。'));
  const meta={id:prefix,series:'JÄTTEBO',cnName:'耶特布 2.5座模块化储物沙发',articleNumber:'394.756.10',dimensions:'210 × 95 × 71 cm',
    subtitle:'宽纹灯芯绒 · 阻尼掀盖储物座箱',materialSummary:'黄绿色灯芯绒、木框与钢制阻尼铰链',estimatedMinutes:50,swatchHex:'#87814A',
    tagline:'两个不同宽度的方形座箱并排连接，抬起软包座盖便能取用箱内的储物空间。'};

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
